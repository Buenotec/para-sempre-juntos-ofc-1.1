import fs from 'fs';
import path from 'path';
import https from 'https';
import http from 'http';

const tracks = [
  { name: 'piano1.mp3', url: 'https://freepd.com/music/Romantic%20Piano.mp3' },
  { name: 'piano2.mp3', url: 'https://freepd.com/music/The%20Snow%20Queen.mp3' },
  { name: 'piano3.mp3', url: 'https://freepd.com/music/In%20the%20Garden.mp3' },
  { name: 'piano4.mp3', url: 'https://freepd.com/music/Wistful%20Rain.mp3' },
  { name: 'piano5.mp3', url: 'https://freepd.com/music/Morning%20Snowflake.mp3' },
  { name: 'piano6.mp3', url: 'https://freepd.com/music/Deep%20Blue.mp3' },
  { name: 'piano7.mp3', url: 'https://freepd.com/music/Quiet%20Time.mp3' }
];

const destDir = path.resolve('./public/audio');

if (!fs.existsSync(destDir)) {
  fs.mkdirSync(destDir, { recursive: true });
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    const request = protocol.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/100.0.0.0 Safari/537.36'
      }
    }, (response) => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        // Handle redirect
        const redirectUrl = response.headers.location.startsWith('http') 
          ? response.headers.location 
          : new URL(response.headers.location, url).href;
        console.log(`Redirecting to: ${redirectUrl}`);
        resolve(downloadFile(redirectUrl, dest));
        return;
      }

      if (response.statusCode !== 200) {
        reject(new Error(`Failed to get '${url}' with status code: ${response.statusCode}`));
        return;
      }

      const fileStream = fs.createWriteStream(dest);
      response.pipe(fileStream);

      fileStream.on('finish', () => {
        fileStream.close();
        console.log(`Downloaded successfully: ${path.basename(dest)}`);
        resolve();
      });

      fileStream.on('error', (err) => {
        fs.unlink(dest, () => {});
        reject(err);
      });
    });

    request.on('error', (err) => {
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

async function run() {
  console.log('Starting downloading classical music assets from freepd.com...');
  for (const t of tracks) {
    const destPath = path.join(destDir, t.name);
    console.log(`Downloading: ${t.name} from ${t.url}`);
    try {
      await downloadFile(t.url, destPath);
    } catch (err) {
      console.error(`Error downloading ${t.name}:`, err.message);
    }
  }
  console.log('All downloads attempt finished!');
  process.exit(0);
}

run();
