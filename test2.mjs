import https from 'https';

const url = 'https://upload.wikimedia.org/wikipedia/commons/c/c2/Claude_Debussy_-_Clair_de_lune%2C_Reyer_1906.ogg';

https.get(url, (res) => {
  console.log(`Status: ${res.statusCode}`);
  process.exit(0);
}).on('error', (e) => {
  console.log(`Error: ${e.message}`);
  process.exit(1);
});
