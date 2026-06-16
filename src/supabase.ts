import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { get, set } from 'idb-keyval';

// Environment variables
const supabaseUrl = (import.meta as any).env.VITE_SUPABASE_URL || 'https://xsxhwqutcodjikjccyep.supabase.co';
const supabaseAnonKey = (import.meta as any).env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_2vL7wXi7L8c_w_DqaBF6mA_lBU2gHLZ';

// Create a single supabase client for interacting with your database
let supabase: SupabaseClient | null = null;
if (supabaseUrl && supabaseAnonKey) {
  supabase = createClient(supabaseUrl, supabaseAnonKey);
}

// Memory fallback store for sandboxed environments
const memoryStore = new Map<string, any>();

const idbTimeout = <T>(promise: Promise<T>, timeoutMs = 300): Promise<T> => {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('IDB timeout')), timeoutMs))
  ]);
};

async function safeGet(key: string): Promise<any> {
  try {
    return await idbTimeout(get(key), 300);
  } catch (err) {
    console.warn(`IndexedDB get failed or timed out for key "${key}", trying localStorage fallback:`, err);
    try {
      const val = localStorage.getItem(key);
      return val ? JSON.parse(val) : undefined;
    } catch (_) {
      return memoryStore.get(key);
    }
  }
}

async function safeSet(key: string, val: any): Promise<void> {
  try {
    await idbTimeout(set(key, val), 400);
  } catch (err) {
    console.warn(`IndexedDB set failed or timed out for key "${key}", trying localStorage fallback:`, err);
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {
      memoryStore.set(key, val);
    }
  }
}

// Types
export interface Story {
  id: string;
  title?: string;
  content?: string;
  photo_full: string;
  photo_thumb: string;
  song_url?: string;
  created_at: number;
  type: 'photo' | 'config' | 'letter';
  metadata?: any;
}

// Environment variables
const CLOUDINARY_CLOUD_NAME = (import.meta as any).env.VITE_CLOUDINARY_CLOUD_NAME || 'dx7euyrhp';
const CLOUDINARY_UPLOAD_PRESET = (import.meta as any).env.VITE_CLOUDINARY_UPLOAD_PRESET || 'romance_app';

// Verify credentials presence
export const isConfigured = {
  supabase: Boolean(supabase),
  cloudinary: Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_UPLOAD_PRESET)
};

export function getSupabase() {
  return supabase;
}

// API Limiter (used for compatibility)
class TokenBucketRateLimiter {
  private queue: (() => void)[] = [];
  private lastRequestTime = 0;
  private minInterval = 200;

  async enqueue<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push(async () => {
        try {
          const result = await fn();
          resolve(result);
        } catch (error) {
          reject(error);
        }
      });
      this.process();
    });
  }

  private process() {
    if (this.queue.length === 0) return;
    const now = Date.now();
    const elapsed = now - this.lastRequestTime;
    if (elapsed >= this.minInterval) {
      const nextCall = this.queue.shift();
      if (nextCall) {
        this.lastRequestTime = now;
        nextCall();
      }
      if (this.queue.length > 0) {
        setTimeout(() => this.process(), this.minInterval);
      }
    } else {
      setTimeout(() => this.process(), this.minInterval - elapsed);
    }
  }
}
export const apiLimiter = new TokenBucketRateLimiter();

export function compressImage(file: File, maxSizeKB: number = 300): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (e) => {
      const img = new Image();
      img.src = e.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        
        const maxDim = 1200;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.8;
        let compressed = canvas.toDataURL('image/jpeg', quality);

        while (compressed.length / 1024 > maxSizeKB && quality > 0.15) {
          quality -= 0.1;
          compressed = canvas.toDataURL('image/jpeg', quality);
        }

        resolve(compressed);
      };
      img.onerror = () => reject(new Error('Image loading failed'));
    };
    reader.onerror = () => reject(new Error('File reading failed'));
  });
}

function base64ToBlob(base64Data: string, contentType = 'image/jpeg'): Blob {
  try {
    const parts = base64Data.split(',');
    const byteCharacters = atob(parts[1] || parts[0]);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], { type: contentType });
  } catch (err) {
    console.warn("Failed to convert base64 to blob:", err);
    return new Blob([], { type: contentType });
  }
}

export async function uploadPhoto(file: File): Promise<{ full: string; thumb: string }> {
  const base64Data = await compressImage(file, 300);

  if (!isConfigured.cloudinary) {
    console.warn("Cloudinary not configured. Using Base64 fallback.");
    return { full: base64Data, thumb: base64Data };
  }

  try {
    const formData = new FormData();
    formData.append('file', base64Data);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Cloudinary upload failed: ${response.statusText} - ${errText}`);
    }

    const data = await response.json();
    const secureUrl = data.secure_url;

    const parts = secureUrl.split('upload/');
    if (parts.length === 2 && secureUrl.includes('cloudinary.com')) {
      const thumbUrl = `${parts[0]}upload/f_auto,q_auto,w_100,h_100,c_fill/${parts[1]}`;
      const fullUrl = `${parts[0]}upload/f_auto,q_auto,w_1200,c_limit/${parts[1]}`;
      return { full: fullUrl, thumb: thumbUrl };
    }

    return { full: secureUrl, thumb: secureUrl };
  } catch (err: any) {
    console.warn("Cloudinary upload failed, attempting Base64 fallback:", err?.message || err);
    return { full: base64Data, thumb: base64Data };
  }
}

export async function uploadSong(file: File): Promise<string> {
  const maxSongSize = 5 * 1024 * 1024;
  if (file.size > maxSongSize) {
    throw new Error("Aviso: O arquivo de música deve ser menor que 5MB.");
  }

  if (isConfigured.cloudinary) {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

      const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`, {
        method: 'POST',
        body: formData
      });

      if (response.ok) {
        const data = await response.json();
        return data.secure_url;
      }
      
      const errText = await response.text();
      console.warn("Cloudinary upload failed for music:", errText);
    } catch (err) {
      console.warn("Cloudinary music upload error: ", err);
    }
  }

  console.warn("Using local object URL fallback for music.");
  return URL.createObjectURL(file);
}

export async function saveStory(story: Partial<Story>): Promise<Story> {
  const finalStory: Story = {
    id: story.id || Math.random().toString(36).substring(7),
    title: story.title || '',
    content: story.content || '',
    photo_full: story.photo_full || '',
    photo_thumb: story.photo_thumb || '',
    song_url: story.song_url || '',
    created_at: story.created_at || Date.now(),
    type: story.type || 'photo',
    metadata: story.metadata || {}
  };

  const saveLocal = async () => {
    const localStories = await getLocalStories();
    const updated = [finalStory, ...localStories.filter(s => s.id !== finalStory.id)];
    await safeSet('local-stories-db', updated);
    clearCache();
    return finalStory;
  };

  return apiLimiter.enqueue(async () => {
    if (!supabase) {
      return await saveLocal();
    }
    
    try {
      let data = null;
      let error = null;
      let retries = 3;

      while (retries > 0) {
        try {
          const result = await supabase.from('stories').upsert({
            id: finalStory.id,
            title: finalStory.title,
            content: finalStory.content,
            photo_full: finalStory.photo_full,
            photo_thumb: finalStory.photo_thumb,
            song_url: finalStory.song_url,
            created_at: new Date(finalStory.created_at).toISOString(),
            type: finalStory.type,
            metadata: finalStory.metadata
          }).select().single();
          
          data = result.data;
          error = result.error;
          
          if (!error) break;
        } catch (e: any) {
          error = e;
        }
        retries--;
        if (retries > 0) await new Promise(r => setTimeout(r, 1000));
      }
      
      if (error) {
        throw error;
      }
      
      // Update local mirror for robustness
      await saveLocal();
      return finalStory;
    } catch (err: any) {
      console.warn(`Supabase save connection exception. Falling back to local sandbox:`, err?.message || err);
      return await saveLocal();
    }
  });
}

export async function deleteStory(id: string): Promise<void> {
  const deleteLocal = async () => {
    const localStories = await getLocalStories();
    const filtered = localStories.filter(s => s.id !== id);
    await safeSet('local-stories-db', filtered);
    clearCache();
  };

  return apiLimiter.enqueue(async () => {
    if (!supabase) {
      await deleteLocal();
      return;
    }
    
    try {
      let error = null;
      let retries = 3;

      while (retries > 0) {
        try {
          const result = await supabase.from('stories').delete().eq('id', id);
          error = result.error;
          if (!error) break;
        } catch (e: any) {
          error = e;
        }
        retries--;
        if (retries > 0) await new Promise(r => setTimeout(r, 1000));
      }
      
      if (error) throw error;
      clearCache();
    } catch (err: any) {
      console.warn(`Supabase delete connection exception. Falling back to local sandbox:`, err?.message || err);
      await deleteLocal();
    }
  });
}

const sessionCache = new Map<string, any>();
const CACHE_STORY_LIFETIME = 60 * 60 * 1000;

function clearCache() {
  sessionCache.clear();
  localStorage.removeItem('cached_stories_timestamp');
  localStorage.removeItem('cached_stories');
}

async function getLocalStories(): Promise<Story[]> {
  try {
    return (await safeGet('local-stories-db')) || [];
  } catch (err) {
    console.warn("getLocalStories failure:", err);
    return [];
  }
}

export async function fetchAllStories(): Promise<Story[]> {
  const now = Date.now();
  const cachedTime = Number(localStorage.getItem('cached_stories_timestamp') || '0');
  const cachedBytes = localStorage.getItem('cached_stories');

  if (cachedBytes && (now - cachedTime < CACHE_STORY_LIFETIME)) {
    try {
      const decoded = JSON.parse(cachedBytes);
      if (Array.isArray(decoded)) {
        return decoded;
      }
    } catch (_) {}
  }

  let finalStories: Story[] = [];

  try {
    finalStories = await apiLimiter.enqueue(async () => {
      if (!supabase) {
        return await getLocalStories();
      }

      let data = null;
      let error = null;
      let retries = 3;

      while (retries > 0) {
        try {
          const result = await supabase
            .from('stories')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(500);
          data = result.data;
          error = result.error;
          
          if (!error) break;
        } catch (e: any) {
          error = e;
        }
        retries--;
        if (retries > 0) await new Promise(r => setTimeout(r, 1000));
      }
        
      if (error) {
        throw error;
      }

      const remoteData = (data || []).map((row: any) => ({
        id: row.id,
        title: row.title,
        content: row.content,
        photo_full: row.photo_full || '',
        photo_thumb: row.photo_thumb || '',
        song_url: row.song_url || '',
        created_at: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
        type: row.type as any,
        metadata: row.metadata || {}
      }));
      
      // Sync to local mirror
      safeSet('local-stories-db', remoteData).catch(() => {});
      
      return remoteData;
    });
  } catch (err) {
    console.error("Supabase live fetch failed, fallback to offline sandbox:", err);
    finalStories = await getLocalStories();
  }

  try {
    localStorage.setItem('cached_stories', JSON.stringify(finalStories));
    localStorage.setItem('cached_stories_timestamp', String(now));
  } catch (err) {
    console.warn("Could not save cache to local storage (quota exceeded?):", err);
  }

  return finalStories;
}

export async function getSlideshowPhotos(storyId: string): Promise<{ id: string; thumb: string; full: string }[]> {
  const cacheKey = `slideshow-${storyId}`;
  if (sessionCache.has(cacheKey)) {
    return sessionCache.get(cacheKey);
  }

  const stories = await fetchAllStories();
  const photos = stories
    .filter(s => s.type === 'photo')
    .map(s => ({
      id: s.id,
      thumb: s.photo_thumb,
      full: s.photo_full
    }));

  sessionCache.set(cacheKey, photos);
  return photos;
}

const loadedImgCache = new Set<string>();

export function preloadSlideshow(photoUrls: string[]): void {
  if (!photoUrls || photoUrls.length === 0) return;
  photoUrls.forEach(url => {
    if (loadedImgCache.has(url)) return;
    const img = new Image();
    img.src = url;
    img.onload = () => {
      loadedImgCache.add(url);
    };
  });
}

const objectUrlRegistry = new Map<string, string>();

export async function getCachedSongUrl(songId: string, remoteUrl: string): Promise<string> {
  if (objectUrlRegistry.has(songId)) {
    return objectUrlRegistry.get(songId)!;
  }

  const cacheKey = `cached-song-blob-${songId}`;

  try {
    const cachedBlob: Blob | undefined = await safeGet(cacheKey);

    if (cachedBlob) {
      const objUrl = URL.createObjectURL(cachedBlob);
      objectUrlRegistry.set(songId, objUrl);
      console.log(`[Audio Cache] Loaded ${songId} from local IndexedDB.`);
      return objUrl;
    }
  } catch (err) {}

  console.log(`[Audio Cache] Miss on ${songId}. Streaming remote URL instantly.`);
  
  (async () => {
    try {
      const res = await fetch(remoteUrl);
      if (!res.ok) return;
      const blob = await res.blob();
      await safeSet(cacheKey, blob);
      
      const objUrl = URL.createObjectURL(blob);
      objectUrlRegistry.set(songId, objUrl);
      console.log(`[Audio Cache] Asynchronously cached ${songId} for subsequent playbacks.`);
    } catch (err) {}
  })();

  return remoteUrl;
}
