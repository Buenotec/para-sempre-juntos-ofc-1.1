import https from 'https';

const urls = [
  'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
  'https://cdn.pixabay.com/audio/2022/01/26/audio_d0c6ff1bc1.mp3',
  'https://upload.wikimedia.org/wikipedia/commons/e/ea/Pachelbel_-_Canon_in_D_Major.ogg',
  'https://upload.wikimedia.org/wikipedia/commons/c/c2/Claude_Debussy_-_Clair_de_lune%2C_Reyer_1906.ogg',
  'https://upload.wikimedia.org/wikipedia/commons/5/52/Chopin_Nocturne_Op_9_No_2_60P_237kbs.ogg',
  'https://upload.wikimedia.org/wikipedia/commons/b/b5/Chopin_-_Nocturne_Op._9_No._2.ogg',
  'https://ia801402.us.archive.org/30/items/clair-de-lune_202108/Clair%20de%20Lune.mp3'
];

urls.forEach(urlStr => {
  https.get(urlStr, (res) => {
    console.log(`URL: ${urlStr}`);
    console.log(`Status: ${res.statusCode} Content-Type: ${res.headers['content-type']}`);
  }).on('error', (e) => {
    console.error(`URL: ${urlStr} Error: ${e.message}`);
  });
});
