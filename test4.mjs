import https from 'https';

const url = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Prelude%20in%20C%20(BWV%20846).mp3';

https.get(url, (res) => {
  console.log(`Status: ${res.statusCode}`);
  process.exit(0);
}).on('error', (e) => {
  console.log(`Error: ${e.message}`);
  process.exit(1);
});
