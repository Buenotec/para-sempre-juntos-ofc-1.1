import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence, useMotionValue, useTransform, useSpring } from 'motion/react';
import { Heart, Image as ImageIcon, BookOpen, Plus, Camera, Sparkles, Volume2, VolumeX, Music, Trash2, X, Settings, Clock, LogOut, ChevronLeft, ChevronRight, Play, Pause } from 'lucide-react';
import { get, set } from 'idb-keyval';
import { 
  isConfigured, 
  uploadPhoto, 
  uploadSong, 
  saveStory, 
  deleteStory, 
  fetchAllStories, 
  getSlideshowPhotos, 
  preloadSlideshow
} from './supabase';

const PLAYLIST = [
  { id: '1', name: 'A Thousand Years - Piano', mp3Url: '', youtubeUrl: 'https://www.youtube.com/watch?v=mk3XycambgI' },
  { id: '2', name: 'Perfect - Acoustic', mp3Url: '', youtubeUrl: 'https://www.youtube.com/watch?v=kPhpHvnnn0Q' },
  { id: '3', name: 'Daqui Pra Sempre', mp3Url: '', youtubeUrl: 'https://www.youtube.com/watch?v=2FNiAPNK4Ig' },
  { id: '4', name: 'Ainda Bem', mp3Url: '', youtubeUrl: 'https://www.youtube.com/watch?v=RvGYAFOITNM' },
  { id: '5', name: 'All of Me - Piano', mp3Url: '', youtubeUrl: 'https://www.youtube.com/watch?v=QfgJQUiQFes' },
  { id: '6', name: 'Como É Grande o Meu Amor', mp3Url: '', youtubeUrl: 'https://www.youtube.com/watch?v=WcUshpUcUcg' },
  { id: '7', name: 'De Janeiro a Janeiro', mp3Url: '', youtubeUrl: 'https://www.youtube.com/watch?v=eQvHHmiQ5Ko' }
];

const LOVE_QUOTES = [
  "Em cada sorriso teu, encontro o meu lugar.",
  "Nosso amor é a melhor parte da minha história.",
  "Meu coração bate mais forte quando estou contigo.",
  "Você é a poesia que o meu coração recita.",
  "Ao seu lado, o tempo para e a felicidade começa."
];

function getYoutubeId(url: string): string {
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
  const match = url.match(regExp);
  return (match && match[2].length === 11) ? match[2] : '';
}

const FloatingHearts = ({ count = 15 }: { count?: number }) => {
  const hearts = useMemo(() => {
    return Array.from({ length: count }).map(() => ({
      left: Math.random() * 100,
      delay: Math.random() * 5,
      duration: Math.random() * 8 + 8,
      scale: Math.random() * 0.5 + 0.5
    }));
  }, [count]);

  return (
    <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
      {hearts.map((h, i) => (
        <motion.div
          key={i}
          initial={{ 
            y: 0, 
            opacity: 0,
            scale: h.scale
          }}
          animate={{ 
            y: -1200, 
            opacity: [0, 1, 0],
          }}
          transition={{ 
            duration: h.duration,
            repeat: Infinity,
            delay: h.delay,
            ease: "linear"
          }}
          className="absolute text-rose-500 drop-shadow-[0_0_8px_rgba(244,63,94,0.8)] filter"
          style={{ 
            bottom: '-10%',
            left: `${h.left}%`,
            willChange: 'transform, opacity' 
          }}
        >
          <Heart fill="currentColor" strokeWidth={0} className="w-6 h-6 sm:w-8 sm:h-8 opacity-60" />
        </motion.div>
      ))}
    </div>
  );
};

const TiltCard = ({ children }: { children: React.ReactNode }) => {
  const motionX = useMotionValue(0.5);
  const motionY = useMotionValue(0.5);
  
  const springConfig = { damping: 25, stiffness: 200, mass: 0.5 };
  const x = useSpring(motionX, springConfig);
  const y = useSpring(motionY, springConfig);

  const rotateX = useTransform(y, [0, 1], [15, -15]);
  const rotateY = useTransform(x, [0, 1], [-15, 15]);

  const handleMove = (e: React.MouseEvent | React.TouchEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    motionX.set((clientX - rect.left) / rect.width);
    motionY.set((clientY - rect.top) / rect.height);
  };

  const handleLeave = () => {
    // Retorna suavemente ao centro através do spring
    motionX.set(0.5);
    motionY.set(0.5);
  };

  return (
    <motion.div
      style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      onTouchMove={handleMove}
      onTouchEnd={handleLeave}
      className="bg-black/10 backdrop-blur-[2px] p-6 sm:p-8 rounded-[2rem] border border-white/5 w-[85%] max-w-[320px] mx-auto transform-gpu"
    >
      <div style={{ transform: "translateZ(40px)" }}>
        {children}
      </div>
    </motion.div>
  );
};

type Photo = { id: string; url: string; thumbUrl: string; createdAt: number };

export default function App() {
  const [hasEntered, setHasEntered] = useState(false);
  const [activeTab, setActiveTab] = useState<'home' | 'letter' | 'gallery'>('home');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSongIndex, setCurrentSongIndex] = useState(0);
  const [showMusicMenu, setShowMusicMenu] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [slideSpeed, setSlideSpeed] = useState(8000);
  const [isAutoplay, setIsAutoplay] = useState(true);
  const [audioProvider, setAudioProvider] = useState<'youtube' | 'mp3'>('youtube');
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = 0.5;
    }
  }, []);

  const loadedSongIndexRef = useRef<number | null>(null);

  const [loadedFullImages, setLoadedFullImages] = useState<Set<string>>(new Set());
  const [isUploading, setIsUploading] = useState(false);
  const [activeZoomPhoto, setActiveZoomPhoto] = useState<Photo | null>(null);

  // Load photos & configurations once on mount
  useEffect(() => {
    async function loadData() {
      let stories: any[] = [];
      try {
        stories = await fetchAllStories();
      } catch (err) {
        console.warn("Flipped fallback for initial stories load:", err);
      }
      
      // 1. Process config settings safely
      try {
        const configRecord = stories.find(s => s.type === 'config');
        if (configRecord) {
          if (configRecord.metadata?.slideSpeed) setSlideSpeed(configRecord.metadata.slideSpeed);
          
          setAudioProvider('youtube');
        } else {
          // Setup initial default config in database (or local fallback)
          await saveStory({
            id: 'app-config',
            type: 'config',
            metadata: { slideSpeed: 8000, audioProvider: 'youtube' }
          });
          setAudioProvider('youtube');
        }
      } catch (err) {
        console.warn("Soft-caught error during config settings init:", err);
      }

      // 2. Process photos safely
      try {
        const photoStories = stories.filter(s => s.type === 'photo');

        const allMappedPhotos = photoStories.map(p => ({
          id: p.id,
          url: p.photo_full,
          thumbUrl: p.photo_thumb || p.photo_full,
          createdAt: new Date(p.created_at).getTime()
        })).sort((a, b) => a.createdAt - b.createdAt); // Ordenado pelas mais antigas primeiro

        setPhotos(allMappedPhotos);
        preloadSlideshow(allMappedPhotos.map(p => p.url));
      } catch (err) {
        console.error("Erro ao sincronizar fotos iniciais:", err);
      }
    }
    loadData();
  }, []);

  // Background full-resolution image loading for current/next slideshow photo
  useEffect(() => {
    if (photos.length === 0) return;
    
    const currentPhoto = photos[currentSlideIndex];
    if (currentPhoto && !loadedFullImages.has(currentPhoto.id)) {
      const img = new Image();
      img.src = currentPhoto.url;
      img.onload = () => {
        setLoadedFullImages(prev => {
          const next = new Set(prev);
          next.add(currentPhoto.id);
          return next;
        });
      };
    }

    const nextIndex = (currentSlideIndex + 1) % photos.length;
    const nextPhoto = photos[nextIndex];
    if (nextPhoto && !loadedFullImages.has(nextPhoto.id)) {
      const img = new Image();
      img.src = nextPhoto.url;
      img.onload = () => {
        setLoadedFullImages(prev => {
          const next = new Set(prev);
          next.add(nextPhoto.id);
          return next;
        });
      };
    }
  }, [currentSlideIndex, photos, loadedFullImages]);

  // Home Screen Slideshow transition interval
  useEffect(() => {
    if (activeTab !== 'home' || photos.length === 0 || !isAutoplay) return;
    const timer = setInterval(() => {
      setCurrentSlideIndex(prev => (prev + 1) % photos.length);
    }, slideSpeed);
    return () => clearInterval(timer);
  }, [activeTab, photos, slideSpeed, isAutoplay, currentSlideIndex]);

  // Keep MP3 soundtrack synchronized with selection and playing state
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audioProvider !== 'mp3' || !hasEntered || !isPlaying) {
      if (!audio.paused) {
        audio.pause();
      }
      return;
    }

    const currentSrc = PLAYLIST[currentSongIndex]?.mp3Url;
    if (!currentSrc) return;

    const playAudio = async () => {
      // Direct comparison. In the browser, audio.src returns absolute url.
      if (audio.src !== currentSrc) {
        audio.src = currentSrc;
        audio.load();
        loadedSongIndexRef.current = currentSongIndex;
      }

      if (audio.paused) {
        try {
          await audio.play();
        } catch (err: any) {
          const errMsg = String(err?.message || err).toLowerCase();
          if (errMsg.includes('abort') || errMsg.includes('interrupted')) {
            console.log('[Audio] Playback interrupted during source sync.');
          } else {
            console.warn('[Audio] Failed to play MP3 track:', err);
          }
        }
      }
    };

    playAudio();
  }, [isPlaying, hasEntered, currentSongIndex, audioProvider]);

  // Handle high quality photo uploads (compresses & pushes to Cloudinary CDN)
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);
    for (const file of Array.from(files)) {
      try {
        const result = await uploadPhoto(file);
        const photoId = Math.random().toString(36).substring(7);
        const storySave = {
          id: photoId,
          type: 'photo' as const,
          photo_full: result.full,
          photo_thumb: result.thumb,
          created_at: Date.now()
        };
        
        await saveStory(storySave);
        
        setPhotos(prev => [
          {
            id: photoId,
            url: result.full,
            thumbUrl: result.thumb,
            createdAt: storySave.created_at
          },
          ...prev
        ]);

        // Prefill full resolution image is cached
        setLoadedFullImages(prev => {
          const next = new Set(prev);
          next.add(photoId);
          return next;
        });
      } catch (err) {
        console.warn("Falha ao subir foto para o Cloudinary:", err);
      }
    }
    setIsUploading(false);
  };

  // Safe story & photo deletion from Cloudinary references
  const handleDeletePhoto = async (indexToDelete: number) => {
    const photoToDelete = photos[indexToDelete];
    if (photoToDelete) {
      if (currentSlideIndex >= photos.length - 1) {
         setCurrentSlideIndex(0);
      }
      try {
        await deleteStory(photoToDelete.id);
        setPhotos(prev => prev.filter((_, idx) => idx !== indexToDelete));
      } catch (err) {
        console.error("Falha ao excluir foto de recordação:", err);
      }
    }
  };

  const toggleMusic = () => {
    const nextPlaying = !isPlaying;
    setIsPlaying(nextPlaying);
    if (audioProvider === 'mp3') {
      const audio = audioRef.current;
      if (audio) {
        if (nextPlaying) {
          audio.play().catch(e => console.warn("Toggle play failed:", e));
        } else {
          audio.pause();
        }
      }
    }
  };

  return (
    <>
      <audio 
        ref={audioRef} 
        loop 
        style={{ display: 'none' }} 
      />

      {audioProvider === 'youtube' && isPlaying && hasEntered && (
        <div 
           className={`fixed bottom-4 right-4 rounded-xl overflow-hidden shadow-2xl z-50 transition-all duration-300 origin-bottom-right bg-[#090808]/90 pointer-events-auto ${
             showMusicMenu ? 'w-[280px] h-[157px] opacity-100' : 'w-[0px] h-[0px] opacity-0 pointer-events-none'
           }`}
        >
          <iframe 
            src={`https://www.youtube.com/embed/${getYoutubeId(PLAYLIST[currentSongIndex].youtubeUrl)}?autoplay=1&loop=1&playlist=${getYoutubeId(PLAYLIST[currentSongIndex].youtubeUrl)}&controls=0&mute=0`}
            allow="autoplay; encrypted-media"
            className="w-full h-full border-none pointer-events-auto"
          />
        </div>
      )}

      {!hasEntered ? (
        <div 
          className="flex items-center justify-center min-h-[100dvh] w-full bg-stone-950 font-sans cursor-pointer relative overflow-hidden" 
          onClick={() => {
            setHasEntered(true);
            setIsPlaying(true);
            if (audioProvider === 'mp3') {
              const audio = audioRef.current;
              if (audio) {
                audio.src = PLAYLIST[currentSongIndex]?.mp3Url;
                audio.load();
                audio.play()
                  .then(() => {
                    loadedSongIndexRef.current = currentSongIndex;
                  })
                  .catch(e => console.warn("Gate play failed:", e));
              }
            }
          }}
        >
          <FloatingHearts count={45} />
          <div className="relative z-10 flex flex-col items-center">
            <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}>
               <Heart className="w-20 h-20 fill-rose-500 text-rose-500 drop-shadow-[0_0_30px_rgba(244,63,94,0.8)]" />
            </motion.div>
            <h2 className="mt-10 mb-2 text-3xl md:text-5xl font-serif text-rose-100 italic font-light drop-shadow-lg">Juntos para sempre</h2>
            <p className="mt-4 tracking-[0.4em] text-xs md:text-sm uppercase text-rose-200/60 font-medium">Toque para entrar</p>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center min-h-[100dvh] w-full sm:bg-stone-900 sm:p-6 font-sans antialiased text-stone-100 relative overflow-hidden">
          {/* Main Container */}
          <div className="w-full h-[100dvh] sm:w-[420px] sm:h-[850px] bg-[#090808] sm:rounded-[40px] shadow-[0_0_50px_rgba(0,0,0,0.5)] relative overflow-hidden sm:border-[10px] border-stone-800 flex flex-col">
            
            {/* Top Header & Music Controls */}
            <div className="absolute top-0 left-0 w-full z-50 p-6 pointer-events-none select-none">
               <div className="pointer-events-auto flex justify-between gap-3 relative">
                 <div className="flex gap-3 items-center">
                   <button 
                      onClick={() => {
                          setHasEntered(false);
                          setIsPlaying(false);
                      }}
                      title="Voltar à tela inicial"
                      className="w-10 h-10 rounded-full bg-stone-900/40 backdrop-blur-md border border-white/20 flex items-center justify-center text-stone-300 hover:bg-stone-800/80 transition-all shadow-lg cursor-pointer"
                   >
                     <LogOut className="w-4 h-4 ml-[-2px]" />
                   </button>

                   {/* Controle de AutoPlay & Indicador de Página */}
                   {photos.length > 1 && activeTab === 'home' && (
                     <div className="bg-[#615750] rounded-full h-9 px-4 flex items-center shadow-lg pointer-events-auto">
                       <button
                         onClick={(e) => {
                           e.stopPropagation();
                           setIsAutoplay(!isAutoplay);
                         }}
                         className="flex items-center gap-1.5 focus:outline-none cursor-pointer hover:opacity-80 transition-opacity translate-y-[1px]"
                         title={isAutoplay ? "Pausar apresentação automática" : "Retomar apresentação automática"}
                       >
                         {isAutoplay ? (
                           <>
                             <div className="flex gap-[3px]">
                               <div className="w-[3px] h-[11px] rounded-full border-[1.5px] border-[#ff8f9c] bg-[#ff8f9c]/10"></div>
                               <div className="w-[3px] h-[11px] rounded-full border-[1.5px] border-[#ff8f9c] bg-[#ff8f9c]/10"></div>
                             </div>
                             <span className="text-[13px] font-black tracking-wider text-[#ff8f9c] uppercase font-sans">AUTO</span>
                           </>
                         ) : (
                           <>
                             <div className="w-0 h-0 border-t-[5.5px] border-t-transparent border-l-[9px] border-l-stone-300 border-b-[5.5px] border-b-transparent"></div>
                             <span className="text-[13px] font-black tracking-wider text-stone-300 uppercase font-sans">PLAY</span>
                           </>
                         )}
                       </button>
                       <div className="w-[1px] h-[14px] bg-white/15 mx-3"></div>
                       <span className="text-[13px] font-bold text-white tracking-widest font-sans drop-shadow-sm translate-y-[1px]">{currentSlideIndex + 1}/{photos.length}</span>
                     </div>
                   )}
                 </div>
                 <div className="flex gap-3">
                   <button 
                      onClick={() => { setShowSettingsMenu(!showSettingsMenu); setShowMusicMenu(false); }}
                      className="w-10 h-10 rounded-full bg-stone-900/40 backdrop-blur-md border border-white/20 flex items-center justify-center text-stone-300 hover:bg-stone-800/80 transition-all shadow-lg cursor-pointer"
                   >
                     <Settings className="w-5 h-5" />
                   </button>
                   
                   <button 
                      onClick={() => { setShowMusicMenu(!showMusicMenu); setShowSettingsMenu(false); }}
                      className="w-10 h-10 rounded-full bg-stone-900/40 backdrop-blur-md border border-white/20 flex items-center justify-center text-rose-300 hover:bg-stone-800/80 transition-all shadow-lg cursor-pointer"
                   >
                     <Music className="w-4 h-4" />
                   </button>
                   
                   <button 
                      onClick={toggleMusic}
                      className="w-10 h-10 rounded-full bg-stone-900/40 backdrop-blur-md border border-white/20 flex items-center justify-center text-rose-300 hover:bg-stone-800/80 transition-all shadow-lg cursor-pointer"
                   >
                     {isPlaying ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5 opacity-60" />}
                   </button>
                 </div>

                 {/* Config Menu */}
                 <AnimatePresence>
                   {showSettingsMenu && (
                     <motion.div 
                       initial={{ opacity: 0, y: -10, scale: 0.9 }}
                       animate={{ opacity: 1, y: 0, scale: 1 }}
                       exit={{ opacity: 0, y: -10, scale: 0.9 }}
                       className="absolute top-14 right-14 bg-stone-900/95 backdrop-blur-xl border border-white/10 rounded-2xl p-4 min-w-[240px] shadow-2xl z-50 pointer-events-auto"
                     >
                       <div className="flex justify-between items-center pb-3 mb-3 border-b border-white/10">
                         <span className="text-xs font-medium text-stone-400 uppercase tracking-widest flex items-center gap-2"><Settings className="w-3 h-3" /> Configurar</span>
                         <button onClick={() => setShowSettingsMenu(false)} className="text-stone-500 hover:text-stone-300"><X className="w-4 h-4" /></button>
                       </div>
                       <div className="space-y-4">
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center justify-between">
                               <span className="text-sm text-stone-300 flex items-center gap-1"><Clock className="w-4 h-4 text-stone-400" /> Slideshow ({slideSpeed / 1000}s)</span>
                            </div>
                            <input 
                              type="range" 
                              min="2000" 
                              max="15000" 
                              step="1000"
                              value={slideSpeed}
                              onChange={async (e) => {
                                const v = parseInt(e.target.value);
                                setSlideSpeed(v);
                                try {
                                  await saveStory({
                                    id: 'app-config',
                                    type: 'config',
                                    metadata: { slideSpeed: v, audioProvider }
                                  });
                                } catch (err) {
                                  console.error("Erro ao salvar configuração de slideshow:", err);
                                }
                              }}
                              className="w-full h-1 bg-stone-700 rounded-lg appearance-none cursor-pointer accent-rose-500"
                            />
                            <div className="flex justify-between text-[10px] text-stone-500 px-1 mb-4">
                              <span>Rápido</span>
                              <span>Lento</span>
                            </div>
                          </div>
                       </div>
                     </motion.div>
                   )}
                 </AnimatePresence>

                 {/* Music Menu */}
                 <AnimatePresence>
                   {showMusicMenu && (
                     <motion.div 
                       initial={{ opacity: 0, y: -10, scale: 0.9 }}
                       animate={{ opacity: 1, y: 0, scale: 1 }}
                       exit={{ opacity: 0, y: -10, scale: 0.9 }}
                       className="absolute top-14 right-0 bg-stone-900/95 backdrop-blur-xl border border-white/10 rounded-2xl p-2 min-w-[220px] shadow-2xl z-50"
                     >
                       <div className="flex justify-between items-center px-3 pt-2 pb-1 mb-1 border-b border-white/10">
                         <span className="text-xs font-medium text-stone-400 uppercase tracking-widest">Trilha Sonora</span>
                         <button onClick={() => setShowMusicMenu(false)} className="text-stone-500 hover:text-stone-300"><X className="w-4 h-4" /></button>
                       </div>
                       {PLAYLIST.map((song, idx) => (
                         <button 
                           key={song.id}
                           onClick={() => {
                             setCurrentSongIndex(idx);
                             setShowMusicMenu(false);
                             setIsPlaying(true);
                             if (audioProvider === 'mp3') {
                               const audio = audioRef.current;
                               if (audio) {
                                 audio.src = song.mp3Url;
                                 audio.load();
                                 audio.play().catch(e => console.warn('Song click play failed:', e));
                                 loadedSongIndexRef.current = idx;
                               }
                             }
                            }}
                           className={`w-full text-left px-3 py-3 rounded-xl text-sm transition-colors flex items-center gap-2 ${idx === currentSongIndex ? 'bg-rose-500/10 text-rose-300' : 'text-stone-300 hover:bg-stone-800'}`}
                         >
                           {idx === currentSongIndex ? <Volume2 className="w-4 h-4 text-rose-400" /> : <div className="w-4" />}
                           {song.name}
                         </button>
                       ))}
                     </motion.div>
                   )}
                 </AnimatePresence>
               </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden hide-scrollbar relative bg-stone-950">
              <AnimatePresence mode="wait">
                
                {activeTab === 'home' && (
                  <motion.div 
                    key="home"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.5 }}
                    className="h-full flex flex-col items-center justify-center relative p-6 text-center"
                  >
                    {/* Background Slideshow */}
                    <div className="absolute inset-0 z-0 bg-stone-950">
                      <AnimatePresence mode="popLayout">
                        {photos.length > 0 && photos[currentSlideIndex] && (
                          <motion.img 
                            key={photos[currentSlideIndex].id}
                            src={loadedFullImages.has(photos[currentSlideIndex].id) ? photos[currentSlideIndex].url : photos[currentSlideIndex].thumbUrl} 
                            initial={{ opacity: 0, scale: 1.05 }}
                            animate={{ opacity: 0.8, scale: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 1.2 }}
                            className="w-full h-full object-cover absolute inset-0"
                          />
                        )}
                      </AnimatePresence>
                      {/* Gradient clareado para revelar melhor a imagem de fundo */}
                      <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-black/10 to-stone-950/40 pointer-events-none"></div>
                    </div>

                    {/* Botões de Navegação Lateral do Slide */}
                    {photos.length > 1 && (
                      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 flex justify-between px-3 pointer-events-none">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setCurrentSlideIndex(prev => (prev - 1 + photos.length) % photos.length);
                          }}
                          className="w-10 h-10 rounded-full bg-stone-950/40 hover:bg-stone-950/70 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/90 hover:text-rose-400 active:scale-90 pointer-events-auto transition-all shadow-lg cursor-pointer"
                          title="Slide anterior"
                        >
                          <ChevronLeft className="w-6 h-6" />
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setCurrentSlideIndex(prev => (prev + 1) % photos.length);
                          }}
                          className="w-10 h-10 rounded-full bg-stone-950/40 hover:bg-stone-950/70 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/90 hover:text-rose-400 active:scale-90 pointer-events-auto transition-all shadow-lg cursor-pointer"
                          title="Próximo slide"
                        >
                          <ChevronRight className="w-6 h-6" />
                        </button>
                      </div>
                    )}

                    <FloatingHearts />

                    {/* Love Quote Overlay (Top Center) com Controles e Indicador do Slide */}
                    <div className="absolute top-28 left-0 w-full px-8 flex flex-col items-center gap-3 z-30 pointer-events-none">
                      <AnimatePresence mode="wait">
                        {photos.length > 0 && (
                          <motion.div 
                            key={currentSlideIndex}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 1 }}
                            className="bg-transparent backdrop-blur-[2px] rounded-2xl px-6 py-4 border border-white/10 w-full text-center"
                          >
                            <p className="text-white/90 font-serif italic text-base drop-shadow-md">
                              "{LOVE_QUOTES[currentSlideIndex % LOVE_QUOTES.length]}"
                            </p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    <div className="relative z-10 w-full mt-auto mb-12 flex flex-col items-center">
                      <TiltCard>
                         <div className="flex flex-col items-center text-center">
                            <motion.div
                              animate={{ scale: [1, 1.15, 1], opacity: [0.8, 1, 0.8] }}
                              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                            >
                               <Heart className="w-12 h-12 text-rose-500 mb-5 drop-shadow-[0_0_20px_rgba(244,63,94,0.9)] fill-rose-500/80" strokeWidth={0} />
                            </motion.div>
                            <h1 className="text-4xl md:text-5xl font-serif italic mb-3 font-semibold text-white leading-tight drop-shadow-lg">
                              Viviane e<br/>Rodrigo
                            </h1>
                            <div className="h-[2px] w-24 bg-gradient-to-r from-transparent via-rose-400 to-transparent mx-auto my-6 opacity-80"></div>
                            <p className="text-[11px] tracking-[0.3em] uppercase text-white/90 font-bold drop-shadow-md">
                              Feliz Dia dos Namorados
                            </p>
                         </div>
                      </TiltCard>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'letter' && (
                  <motion.div 
                    key="letter"
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.5 }}
                    className="min-h-[100dvh] p-6 pt-24 pb-36 relative bg-gradient-to-b from-stone-900 to-stone-950 text-left"
                  >
                    <Sparkles className="absolute top-20 right-6 text-rose-400/20 w-32 h-32 -z-10 blur-xl" />
                    <motion.h2 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.1 }}
                      className="text-4xl md:text-5xl font-serif text-transparent bg-clip-text bg-gradient-to-b from-rose-100 to-rose-300 mb-10 leading-tight"
                    >
                      Quando o amor<br/>não conhece limites
                    </motion.h2>
                    
                    <div className="space-y-6 text-stone-300 font-light leading-relaxed text-[17px] tracking-wide">
                      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                        <strong className="text-rose-200 font-medium">Tudo começou em 26/04/2025 — a data do meu novo nascimento.</strong><br/>
                        Ali, duas almas decidiram que jamais caminhariam sozinhas.
                      </motion.p>
                      
                      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
                        O tempo avança. As distâncias tentam se impor.<br/>
                        Os dias exigem coragem, e as noites, fé.<br/>
                        Mas nós nos tornamos, um para o outro, o porto seguro em meio a qualquer tempestade.
                      </motion.p>
                      
                      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
                        Enfrentamos guerras que ninguém viu.<br/>
                        Lutas silenciosas contra o medo de perder, contra a saudade que aperta, contra dias em que o cansaço quis vencer.<br/>
                        Encaramos dificuldades que tentaram nos separar —<br/>
                        seja pela distância, pelo orgulho, pelo cansaço ou pelo silêncio.
                      </motion.p>
                      
                      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>
                        Mas há algo que o mundo não consegue quebrar:<br/>
                        a escolha diária de seguir de mãos dadas.
                      </motion.p>
                      
                      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
                        Como árvores que resistem ao vento mais forte,<br/>
                        nosso compromisso se fortaleceu a cada desafio.<br/>
                        Cada batalha perdida para o mundo foi uma vitória guardada no peito.<br/>
                        Porque nunca desistimos um do outro.<br/>
                        Nunca soltamos as mãos.
                      </motion.p>
                      
                      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
                        Em cada tela quebrada que a saudade aproximou,<br/>
                        em cada xícara de café dividida num fim de tarde,<br/>
                        em cada olhar refletido no espelho —<br/>
                        reafirmamos nossa escolha.
                      </motion.p>
                      
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95 }} 
                        animate={{ opacity: 1, scale: 1 }} 
                        transition={{ delay: 0.8 }} 
                        className="my-10 p-8 bg-gradient-to-b from-rose-950/40 to-transparent rounded-3xl border border-rose-900/30 backdrop-blur-xl relative overflow-hidden"
                      >
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-rose-500 to-transparent opacity-30"></div>
                        <p className="text-2xl md:text-3xl font-serif text-rose-200 italic text-center drop-shadow-[0_0_8px_rgba(244,63,94,0.3)]">
                          "Nunca soltaremos as mãos um do outro."
                        </p>
                      </motion.div>
                      
                      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }}>
                        Nossas alianças são o símbolo físico de um laço invisível, inquebrável.<br/>
                        Não importa se o cenário é um pôr do sol dourado,<br/>
                        as luzes da cidade à noite,<br/>
                        ou o campo de batalha silencioso de um dia difícil:<br/>
                        a cumplicidade e a firmeza delicada do nosso toque transformam qualquer lugar no nosso lar.
                      </motion.p>

                      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.0 }} className="pt-4 text-rose-200 font-medium">
                        Porque amor não é só sentir.<br/>
                        É lutar junto.<br/>
                        É vencer junto.<br/>
                        É recomeçar junto.
                      </motion.p>
                      
                      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1 }} className="pt-12 text-center pb-8 mt-8 border-t border-rose-900/30">
                        <p className="text-4xl font-serif text-rose-100 tracking-wide font-light">
                          Para sempre juntos.
                        </p>
                        <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}>
                          <Heart className="w-8 h-8 mx-auto mt-6 text-rose-500 fill-rose-500 drop-shadow-[0_0_15px_rgba(244,63,94,0.8)]" />
                        </motion.div>
                      </motion.div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'gallery' && (
                  <motion.div 
                    key="gallery"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.4 }}
                    className="min-h-[100dvh] p-4 pt-24 pb-36 bg-stone-950"
                  >
                    <div className="flex items-center justify-between mb-8 px-2">
                      <div>
                        <h2 className="text-3xl font-serif text-rose-200">Nossa Linha do Tempo</h2>
                        <p className="text-[10px] text-stone-500 uppercase tracking-widest mt-1">Galeria Eterna</p>
                      </div>
                      <button 
                        onClick={() => !isUploading && fileInputRef.current?.click()}
                        disabled={isUploading}
                        className={`w-12 h-12 flex-shrink-0 rounded-full text-rose-400 flex items-center justify-center transition-all border border-rose-500/30 shadow-[0_0_15px_rgba(244,63,94,0.2)] cursor-pointer ${isUploading ? 'bg-stone-800 border-stone-700 animate-pulse text-stone-500' : 'bg-rose-600/20 hover:bg-rose-500/30'}`}
                      >
                        {isUploading ? (
                          <div className="w-5 h-5 border-2 border-stone-500 border-t-rose-500 rounded-full animate-spin"></div>
                        ) : (
                          <Plus className="w-6 h-6" />
                        )}
                      </button>
                      <input 
                        type="file" 
                        multiple 
                        accept="image/*" 
                        className="hidden" 
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                      />
                    </div>

                    {photos.length === 0 ? (
                       <div className="mt-20 text-center p-8 bg-stone-900/30 rounded-[2rem] border border-stone-800/50 flex flex-col items-center">
                        <div className="w-16 h-16 rounded-full bg-stone-800/50 flex items-center justify-center mb-4">
                           <Camera className="w-8 h-8 text-stone-400" />
                        </div>
                        <h3 className="text-stone-200 font-serif text-xl mb-2">Sem fotos ainda</h3>
                        <p className="text-stone-400 text-sm leading-relaxed">
                          Toque no botão <strong className="text-rose-400">+</strong> acima para iniciar seu álbum apaixonante.
                        </p>
                      </div>
                    ) : (
                      <div className="columns-2 sm:columns-3 gap-3 space-y-3">
                        {photos.map((photo, index) => (
                           <motion.div 
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: index * 0.05 }}
                            key={photo.id} 
                            onClick={() => setActiveZoomPhoto(photo)}
                            className="group relative rounded-2xl overflow-hidden border border-stone-800 hover:border-rose-900/50 transition-colors cursor-pointer"
                          >
                            <img src={photo.thumbUrl || photo.url} alt={`Memory ${index}`} className="w-full h-auto object-cover" />
                            <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 to-transparent opacity-0 md:opacity-0 group-hover:opacity-100 hover:opacity-100 transition-opacity flex items-end justify-center pb-4">
                               <button 
                                 onClick={(e) => { e.stopPropagation(); handleDeletePhoto(index); }}
                                 className="w-10 h-10 bg-red-400/90 backdrop-blur-md rounded-full flex items-center justify-center text-white hover:bg-red-500 transition-transform hover:scale-110 shadow-lg cursor-pointer"
                               >
                                 <Trash2 className="w-4 h-4" />
                               </button>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Floating Bottom Navigation Container */}
            <div className="absolute bottom-6 left-6 right-6 z-50 flex justify-center">
               <div className="bg-stone-900/90 backdrop-blur-2xl border border-stone-800/80 rounded-full p-2 flex items-center justify-between shadow-[0_20px_40px_rgba(0,0,0,0.8)] w-full max-w-md">
                  
                  <button 
                    onClick={() => setActiveTab('home')}
                    className={`group relative flex items-center justify-center gap-2 px-4 md:px-6 py-3 rounded-full transition-all duration-500 cursor-pointer overflow-hidden flex-1 ${
                      activeTab === 'home' 
                        ? 'text-rose-200 bg-rose-950/60 border border-rose-500/50 shadow-[0_0_20px_rgba(225,29,72,0.4),inset_0_0_10px_rgba(225,29,72,0.2)]' 
                        : 'text-stone-400 hover:text-rose-300 hover:bg-rose-950/20 hover:border-rose-900/30 hover:shadow-[0_0_15px_rgba(225,29,72,0.2)] border border-transparent'
                    }`}
                  >
                    {activeTab === 'home' && (
                      <div className="absolute inset-0 bg-gradient-to-r from-rose-600/0 via-rose-500/20 to-rose-600/0 opacity-50 blur-md"></div>
                    )}
                    <Heart className={`w-5 h-5 md:w-5 md:h-5 relative z-10 transition-all duration-500 ${
                      activeTab === 'home' 
                        ? 'fill-rose-400/40 drop-shadow-[0_0_10px_rgba(251,113,133,0.8)] scale-110' 
                        : 'group-hover:fill-rose-500/20 group-hover:drop-shadow-[0_0_8px_rgba(251,113,133,0.5)] group-hover:scale-110'
                    }`} />
                    {activeTab === 'home' && <span className="text-[11px] uppercase tracking-wider font-bold relative z-10 drop-shadow-[0_0_5px_rgba(251,113,133,0.8)] whitespace-nowrap">Início</span>}
                  </button>
                  
                  <button 
                    onClick={() => setActiveTab('letter')}
                    className={`group relative flex items-center justify-center gap-2 px-4 md:px-6 py-3 rounded-full transition-all duration-500 cursor-pointer overflow-hidden flex-1 ${
                      activeTab === 'letter' 
                        ? 'text-rose-200 bg-rose-950/60 border border-rose-500/50 shadow-[0_0_20px_rgba(225,29,72,0.4),inset_0_0_10px_rgba(225,29,72,0.2)]' 
                        : 'text-stone-400 hover:text-rose-300 hover:bg-rose-950/20 hover:border-rose-900/30 hover:shadow-[0_0_15px_rgba(225,29,72,0.2)] border border-transparent'
                    }`}
                  >
                    {activeTab === 'letter' && (
                      <div className="absolute inset-0 bg-gradient-to-r from-rose-600/0 via-rose-500/20 to-rose-600/0 opacity-50 blur-md"></div>
                    )}
                    <BookOpen className={`w-5 h-5 md:w-5 md:h-5 relative z-10 transition-all duration-500 ${
                      activeTab === 'letter' 
                        ? 'fill-rose-400/40 drop-shadow-[0_0_10px_rgba(251,113,133,0.8)] scale-110' 
                        : 'group-hover:fill-rose-500/20 group-hover:drop-shadow-[0_0_8px_rgba(251,113,133,0.5)] group-hover:scale-110'
                    }`} />
                    {activeTab === 'letter' && <span className="text-[11px] uppercase tracking-wider font-bold relative z-10 drop-shadow-[0_0_5px_rgba(251,113,133,0.8)] whitespace-nowrap">História</span>}
                  </button>
                  
                  <button 
                    onClick={() => setActiveTab('gallery')}
                    className={`group relative flex items-center justify-center gap-2 px-4 md:px-6 py-3 rounded-full transition-all duration-500 cursor-pointer overflow-hidden flex-1 ${
                      activeTab === 'gallery' 
                        ? 'text-rose-200 bg-rose-950/60 border border-rose-500/50 shadow-[0_0_20px_rgba(225,29,72,0.4),inset_0_0_10px_rgba(225,29,72,0.2)]' 
                        : 'text-stone-400 hover:text-rose-300 hover:bg-rose-950/20 hover:border-rose-900/30 hover:shadow-[0_0_15px_rgba(225,29,72,0.2)] border border-transparent'
                    }`}
                  >
                    {activeTab === 'gallery' && (
                      <div className="absolute inset-0 bg-gradient-to-r from-rose-600/0 via-rose-500/20 to-rose-600/0 opacity-50 blur-md"></div>
                    )}
                    <ImageIcon className={`w-5 h-5 md:w-5 md:h-5 relative z-10 transition-all duration-500 ${
                      activeTab === 'gallery' 
                        ? 'fill-rose-400/40 drop-shadow-[0_0_10px_rgba(251,113,133,0.8)] scale-110' 
                        : 'group-hover:fill-rose-500/20 group-hover:drop-shadow-[0_0_8px_rgba(251,113,133,0.5)] group-hover:scale-110'
                    }`} />
                    {activeTab === 'gallery' && <span className="text-[11px] uppercase tracking-wider font-bold relative z-10 drop-shadow-[0_0_5px_rgba(251,113,133,0.8)] whitespace-nowrap">Galeria</span>}
                  </button>

               </div>
            </div>
          </div>
        </div>
      )}

      {/* Zoom Lightbox Modal */}
      <AnimatePresence>
        {activeZoomPhoto && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveZoomPhoto(null)}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
          >
            <button 
              onClick={() => setActiveZoomPhoto(null)}
              className="absolute top-6 right-6 text-white/70 hover:text-white bg-stone-900/60 w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md cursor-pointer border border-white/10"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
            <motion.img 
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              src={activeZoomPhoto.url} 
              alt="Recordação ampliada" 
              className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-[0_20px_50px_rgba(0,0,0,0.8)]"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}



