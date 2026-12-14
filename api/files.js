// Backend: semua urusan simpan, ambil, dan hapus file di Vercel Blob
import { put, list, del } from '@vercel/blob';

const ALLOWED = ['pdf', 'docx', 'xlsx', 'jpg', 'jpeg'];
const safe = s => /^[A-Za-z0-9_\- ]+(\/[A-Za-z0-9_\- ]+)?$/.test(s);
const fail = (error, status = 400) => Response.json({ error }, { status });
const save = (path, body) => put(path, body, { access: 'public', addRandomSuffix: false, allowOverwrite: true });

async function all(prefix) {
  let blobs = [], cursor;
  do {
    const r = await list({ prefix, cursor });
    blobs = blobs.concat(r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return blobs;
}

// Publik boleh melihat daftar file
export async function GET() {
  const blobs = await all();
  return Response.json(blobs.map(b => ({ path: b.pathname, url: b.url, size: b.size })));
}

// Hanya admin yang boleh mengubah
export async function POST(request) {
  const password = decodeURIComponent(request.headers.get('x-password') || '');
  if (!process.env.ADMIN_PASSWORD || password !== process.env.ADMIN_PASSWORD) return fail('Password salah', 401);

  const q = new URL(request.url).searchParams;
  const action = q.get('action'), path = q.get('path') || '';

  if (action === 'login') return Response.json({ ok: true });
  if (action === 'deletefile') {
    const found = (await all(path)).filter(b => b.pathname === path);
    if (found.length) await del(found.map(b => b.url));
    return Response.json({ ok: true });
  }
  if (!safe(path)) return fail('Nama hanya boleh huruf, angka, spasi, - dan _');

  if (action === 'mkdir') await save(`${path}/.keep`, 'folder');
  else if (action === 'deletebucket') {
    const found = await all(`${path}/`);
    if (found.length) await del(found.map(b => b.url));
  } else if (action === 'upload') {
    const name = (q.get('name') || '').replace(/[^A-Za-z0-9_\-. ]/g, '_');
    if (!ALLOWED.includes(name.split('.').pop().toLowerCase())) return fail('Format harus PDF, DOCX, XLSX, atau JPG');
    await save(`${path}/${name}`, Buffer.from(await request.arrayBuffer()));
  } else return fail('Aksi tidak dikenal');

  return Response.json({ ok: true });
}
