import https from 'https';

const url = 'https://freepd.com/music/Romantic%20Piano.mp3';

https.get(url, (res) => {
  console.log(`Status: ${res.statusCode}`);
  process.exit(0);
}).on('error', (e) => {
  console.log(`Error: ${e.message}`);
  process.exit(1);
});
