import https from 'https';

const url = 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3';

https.get(url, (res) => {
  console.log(`Status: ${res.statusCode}`);
  process.exit(0);
}).on('error', (e) => {
  console.log(`Error: ${e.message}`);
  process.exit(1);
});
