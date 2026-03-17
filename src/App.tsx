import React, { useState, useCallback } from 'react';
import { PDFDocument } from 'pdf-lib';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, rectSortingStrategy } from '@dnd-kit/sortable';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { UploadCloud, X, Plus, Download, Loader2, FileText, ArrowRight } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface FileItem {
  id: string;
  file: File;
}

function SortableItem({ id, file, onRemove }: { id: string; file: File; onRemove: (id: string) => void }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : 1,
  };

  const isImage = file.type.startsWith('image/');
  const previewUrl = React.useMemo(() => isImage ? URL.createObjectURL(file) : null, [file, isImage]);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "relative flex flex-col items-center justify-center p-3 bg-white border-2 rounded-2xl shadow-sm group w-40 h-56 cursor-grab active:cursor-grabbing",
        isDragging ? "border-[#e5322d] shadow-xl scale-105 opacity-90" : "border-transparent hover:border-red-200"
      )}
      {...attributes}
      {...listeners}
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onRemove(id);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute -top-2 -right-2 p-1.5 bg-white border border-gray-200 rounded-full shadow-md text-gray-500 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity z-20 hover:scale-110"
      >
        <X className="w-4 h-4" />
      </button>
      
      <div className="w-full h-36 mb-3 flex items-center justify-center bg-gray-50 rounded-xl overflow-hidden border border-gray-100">
        {isImage && previewUrl ? (
          <img src={previewUrl} alt={file.name} className="w-full h-full object-cover pointer-events-none" />
        ) : (
          <div className="relative flex flex-col items-center justify-center w-full h-full bg-red-50 text-[#e5322d]">
            <FileText className="w-16 h-16" strokeWidth={1.5} />
            <span className="absolute bottom-2 text-[10px] font-bold uppercase tracking-wider bg-white/80 px-2 py-0.5 rounded">PDF</span>
          </div>
        )}
      </div>
      
      <div className="w-full px-1">
        <p className="text-xs font-semibold text-gray-700 truncate w-full text-center" title={file.name}>
          {file.name}
        </p>
        <p className="text-[10px] text-gray-400 mt-0.5 text-center">
          {(file.size / 1024 / 1024).toFixed(2)} MB
        </p>
      </div>
    </div>
  );
}

export default function App() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [mergedBlob, setMergedBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const droppedFiles = Array.from(e.dataTransfer.files).filter(
      f => f.type === 'application/pdf' || f.type.startsWith('image/')
    );
    
    if (droppedFiles.length > 0) {
      setFiles(prev => [
        ...prev,
        ...droppedFiles.map(file => ({ id: Math.random().toString(36).substring(7), file }))
      ]);
      setMergedBlob(null);
    }
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files).filter(
        f => f.type === 'application/pdf' || f.type.startsWith('image/')
      );
      setFiles(prev => [
        ...prev,
        ...selectedFiles.map(file => ({ id: Math.random().toString(36).substring(7), file }))
      ]);
      setMergedBlob(null);
    }
    e.target.value = '';
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    if (over && active.id !== over.id) {
      setFiles((items) => {
        const oldIndex = items.findIndex(item => item.id === active.id);
        const newIndex = items.findIndex(item => item.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const mergeFiles = async () => {
    if (files.length === 0) return;
    
    setIsMerging(true);
    setError(null);
    
    try {
      const mergedPdf = await PDFDocument.create();

      for (const item of files) {
        const { file } = item;
        const arrayBuffer = await file.arrayBuffer();
        
        if (file.type === 'application/pdf') {
          const pdf = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
          const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
          copiedPages.forEach((page) => mergedPdf.addPage(page));
        } else if (file.type.startsWith('image/')) {
          let image;
          if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
            image = await mergedPdf.embedJpg(arrayBuffer);
          } else if (file.type === 'image/png') {
            image = await mergedPdf.embedPng(arrayBuffer);
          } else {
            continue;
          }
          
          const page = mergedPdf.addPage([image.width, image.height]);
          page.drawImage(image, {
            x: 0,
            y: 0,
            width: image.width,
            height: image.height,
          });
        }
      }

      const pdfBytes = await mergedPdf.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      setMergedBlob(blob);
    } catch (err) {
      console.error(err);
      setError('Failed to merge files. Some files might be corrupted or password protected.');
    } finally {
      setIsMerging(false);
    }
  };

  const downloadMerged = () => {
    if (!mergedBlob) return;
    const url = URL.createObjectURL(mergedBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'merged_document.pdf';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#f5f5fa] font-sans text-gray-800">
      <header className="bg-white shadow-sm py-4 px-6 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-2 text-[#e5322d] font-bold text-xl">
          <FileText className="w-6 h-6 fill-current" />
          <span>Unlimited Merge</span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-6 flex flex-col items-center justify-center min-h-[calc(100vh-72px)]">
        {files.length === 0 ? (
          <div 
            className={cn(
              "w-full max-w-3xl p-12 rounded-3xl border-4 border-dashed transition-all duration-200 flex flex-col items-center justify-center text-center bg-white",
              isDragging ? "border-[#e5322d] bg-red-50 scale-105" : "border-gray-300 hover:border-[#e5322d] hover:bg-red-50/30"
            )}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <UploadCloud className="w-24 h-24 text-[#e5322d] mb-6" />
            <h1 className="text-4xl font-bold mb-4 text-gray-900">Merge PDF files</h1>
            <p className="text-xl text-gray-500 mb-8 max-w-lg">
              Combine PDFs and images in the order you want with the easiest PDF merger available. No limits, completely free.
            </p>
            
            <label className="bg-[#e5322d] hover:bg-[#d42a26] text-white text-xl font-semibold py-4 px-10 rounded-full cursor-pointer transition-colors shadow-lg hover:shadow-xl active:scale-95">
              Select PDF files
              <input 
                type="file" 
                multiple 
                accept=".pdf,image/jpeg,image/png,image/jpg" 
                className="hidden" 
                onChange={handleFileSelect}
              />
            </label>
            <p className="mt-4 text-sm text-gray-400">or drop PDFs here</p>
          </div>
        ) : mergedBlob ? (
          <div className="w-full max-w-2xl bg-white p-12 rounded-3xl shadow-xl flex flex-col items-center text-center animate-in fade-in zoom-in duration-300">
            <div className="w-24 h-24 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-6">
              <Download className="w-12 h-12" />
            </div>
            <h2 className="text-4xl font-bold mb-4 text-gray-900">PDFs have been merged!</h2>
            <p className="text-lg text-gray-500 mb-8">
              Your files have been successfully combined into one single PDF.
            </p>
            
            <div className="flex flex-col sm:flex-row gap-4">
              <button 
                onClick={downloadMerged}
                className="bg-[#e5322d] hover:bg-[#d42a26] text-white text-xl font-semibold py-4 px-10 rounded-full transition-colors shadow-lg hover:shadow-xl active:scale-95 flex items-center justify-center gap-2"
              >
                <Download className="w-6 h-6" />
                Download merged PDF
              </button>
              
              <button 
                onClick={() => {
                  setFiles([]);
                  setMergedBlob(null);
                }}
                className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-lg font-semibold py-4 px-8 rounded-full transition-colors active:scale-95"
              >
                Merge more files
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full flex flex-col lg:flex-row gap-8 items-start">
            <div className="flex-1 w-full">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-800">
                  {files.length} file{files.length !== 1 ? 's' : ''} selected
                </h2>
                <label className="flex items-center gap-2 text-[#e5322d] font-semibold hover:bg-red-50 px-4 py-2 rounded-full cursor-pointer transition-colors">
                  <Plus className="w-5 h-5" />
                  Add more files
                  <input 
                    type="file" 
                    multiple 
                    accept=".pdf,image/jpeg,image/png,image/jpg" 
                    className="hidden" 
                    onChange={handleFileSelect}
                  />
                </label>
              </div>
              
              <div className="bg-gray-200/50 p-6 rounded-3xl border border-gray-200 min-h-[400px]">
                <DndContext 
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext 
                    items={files.map(f => f.id)}
                    strategy={rectSortingStrategy}
                  >
                    <div className="flex flex-wrap gap-4">
                      {files.map((file) => (
                        <SortableItem key={file.id} id={file.id} file={file.file} onRemove={removeFile} />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              </div>
            </div>
            
            <div className="w-full lg:w-80 bg-white p-6 rounded-3xl shadow-lg border border-gray-100 sticky top-24">
              <h3 className="text-xl font-bold mb-4">Merge options</h3>
              <p className="text-sm text-gray-500 mb-6">
                Drag and drop files to reorder them. The files will be merged in the order they appear.
              </p>
              
              {error && (
                <div className="bg-red-50 text-red-600 p-4 rounded-xl text-sm mb-6 border border-red-100">
                  {error}
                </div>
              )}
              
              <button
                onClick={mergeFiles}
                disabled={isMerging || files.length === 0}
                className="w-full bg-[#e5322d] hover:bg-[#d42a26] disabled:bg-red-300 text-white text-xl font-bold py-4 px-6 rounded-full transition-all shadow-lg hover:shadow-xl active:scale-95 flex items-center justify-center gap-2"
              >
                {isMerging ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin" />
                    Merging...
                  </>
                ) : (
                  <>
                    Merge PDF
                    <ArrowRight className="w-6 h-6" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
