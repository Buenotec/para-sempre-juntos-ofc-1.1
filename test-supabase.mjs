import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://xsxhwqutcodjikjccyep.supabase.co';
const supabaseAnonKey = 'sb_publishable_2vL7wXi7L8c_w_DqaBF6mA_lBU2gHLZ';

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function test() {
  console.log("Testing Supabase connection...");
  const { data, error } = await supabase.from('stories').select('*').limit(1);
  console.log("Select result:", JSON.stringify({ data, error }, null, 2));

  if (error) return;

  const { data: d2, error: e2 } = await supabase.from('stories').upsert({
    id: 'test-id-123',
    type: 'photo',
    photo_full: 'test',
    photo_thumb: 'test',
    created_at: new Date().toISOString(),
    metadata: { "hello": "world" },
    title: "testing",
    content: "testing content",
    song_url: ""
  }).select();
  console.log("Upsert result:", JSON.stringify({ d2, e2 }, null, 2));
}

test();
