// Lists the files of a CRI CPK archive of the game (the unit sprites, icons and pictures are inside them, e.g.
// native/common_lang/sd/unit/Ver20_unit6_common.cpk of a release pack: take it out with zipget.cjs first), and copies
// out the ones whose name contains a text. Only stored (not compressed) files are copied.
// usage: node cpk.cjs <archive.cpk>                    -> prints "name size extracted-size offset" per file
//        node cpk.cjs <archive.cpk> 820990407 <folder>  -> copies the files whose name contains 820990407
const fs = require('fs');
const f = fs.readFileSync(process.argv[2]);
function utf(buf) {
  if (buf.toString('latin1', 0, 4) !== '@UTF') {
    buf = Buffer.from(buf); let m = 0x655f; const t = 0x4115;
    for (let i = 0; i < buf.length; i++) { buf[i] ^= m & 0xff; m = (m * t) & 0xffff; }
  }
  const size = buf.readUInt32BE(4), b = buf.subarray(8, 8 + size);
  const rowsOff = b.readUInt16BE(2), strOff = b.readUInt32BE(4), dataOff = b.readUInt32BE(8);
  const cols = b.readUInt16BE(16), rowLen = b.readUInt16BE(18), nrows = b.readUInt32BE(20);
  const str = (o) => { const s = strOff + o; return b.toString('latin1', s, b.indexOf(0, s)); };
  const read = (type, o) => { switch (type) {
    case 0: case 1: return [b.readUInt8(o), 1]; case 2: case 3: return [b.readUInt16BE(o), 2];
    case 4: case 5: return [b.readUInt32BE(o), 4]; case 6: case 7: return [Number(b.readBigUInt64BE(o)), 8];
    case 8: return [b.readFloatBE(o), 4]; case 0xa: return [str(b.readUInt32BE(o)), 4];
    case 0xb: return [[b.readUInt32BE(o), b.readUInt32BE(o + 4)], 8]; default: throw new Error('type ' + type); } };
  let o = 24; const defs = [];
  for (let c = 0; c < cols; c++) {
    const flags = b[o]; const name = str(b.readUInt32BE(o + 1)); o += 5; let constVal;
    if ((flags & 0xf0) === 0x30) { const [v, l] = read(flags & 0xf, o); constVal = v; o += l; }
    defs.push({ flags, name, constVal });
  }
  const rows = [];
  for (let r = 0; r < nrows; r++) {
    let p = rowsOff + r * rowLen; const row = {};
    for (const d of defs) {
      if ((d.flags & 0xf0) === 0x30) row[d.name] = d.constVal;
      else if ((d.flags & 0xf0) === 0x50) { const [v, l] = read(d.flags & 0xf, p); row[d.name] = v; p += l; }
    }
    rows.push(row);
  }
  return rows;
}
const header = utf(f.subarray(16, 16 + 0x800 + 8));
const h = header[0];
const tocOff = Number(h.TocOffset);
const toc = utf(f.subarray(tocOff + 16));
const [, , , filter, folder] = process.argv;
const base = Math.min(tocOff, Number(h.ContentOffset ?? tocOff));
for (const r of toc) {
  const name = `${r.DirName}/${r.FileName}`, offset = Number(r.FileOffset) + base;
  if (!filter) console.log(name, r.FileSize, r.ExtractSize, offset);
  else if (name.includes(filter)) {
    if (r.FileSize !== r.ExtractSize) { console.log('compressed, skipped:', name); continue; }
    const out = require('path').join(folder, r.FileName);
    fs.writeFileSync(out, f.subarray(offset, offset + r.FileSize));
    console.log('saved', out);
  }
}
