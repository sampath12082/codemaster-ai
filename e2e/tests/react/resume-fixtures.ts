import { createHmac, createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';

// Resume files built in memory, so no binary fixtures are committed. The hostile ones are the same kinds the server
// tests use. The EICAR antivirus test string is assembled from two halves so that this source file is not itself
// flagged by antivirus software on a developer PC.

export const RESUME_LINES = [
  'Asha Verma',
  'Senior Backend Engineer, 9 years of experience',
  'Technical Skills',
  'Languages: Java, Kotlin, SQL',
  'Frameworks: Spring Boot, Hibernate, JPA, Kafka',
  'Cloud: AWS, S3, SQS, Docker, Kubernetes',
  'Experience',
  'Lead Engineer, Northwind Payments',
  '2019 - Present',
  '- Built microservices on Spring Boot that process 2M payments a day',
  '- Moved the settlement pipeline to Kafka and cut latency by 60%',
  'Projects',
  'Ledger Reconciliation Service',
  '- Event-driven reconciliation using Kafka and SQS with idempotent consumers',
  'Education',
  'B.Tech Computer Science, National Institute of Technology, 2014',
];

export const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$' + 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

const escapePdf = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/** A one-page text PDF with a correct cross-reference table. `catalogExtra` is added to the document catalog. */
export function makePdf(lines: string[] = RESUME_LINES, catalogExtra = ''): Buffer {
  const text = lines.map((l) => `(${escapePdf(l)}) Tj T*`).join('\n');
  const stream = `BT /F1 10 Tf 13 TL 40 760 Td\n${text}\nET`;
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R ${catalogExtra} >>`,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

export const pdfWithOpenActionJavaScript = () =>
  makePdf(RESUME_LINES, '/OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >>');

/** A zip with stored (uncompressed) entries, which is all an Office Open XML package needs. */
export function makeZip(entries: Record<string, string | Buffer>): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const data = Buffer.from(content);
    const nameBytes = Buffer.from(name);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const centralBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBytes, end]);
}

const NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const MAIN_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A plain Word document, with optional changes that turn it into one of the files the scanner must refuse. */
export function makeDocx(opts: { macro?: boolean; extra?: Record<string, string | Buffer> } = {}): Buffer {
  const paragraphs = RESUME_LINES.map((l) => `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(l)}</w:t></w:r></w:p>`).join('');
  const type = opts.macro ? 'application/vnd.ms-word.document.macroEnabled.main+xml' : MAIN_TYPE;
  return makeZip({
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + `<Override PartName="/word/document.xml" ContentType="${type}"/></Types>`,
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml':
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${NS}"><w:body>${paragraphs}</w:body></w:document>`,
    ...(opts.extra ?? {}),
  });
}

export const macroDocx = () => makeDocx({ macro: true, extra: { 'word/vbaProject.bin': Buffer.from([0xd0, 0xcf, 0x11, 0xe0]) } });

export const executableNamedPdf = () => Buffer.concat([Buffer.from('MZ'), Buffer.alloc(2048)]);

export const eicarPdf = () => Buffer.concat([makePdf(), Buffer.from(`\n${EICAR}\n`)]);

/** The headers a portal sends: key, timestamp, candidate, the file's SHA-256 and an HMAC over those. */
export function portalHeaders(file: Buffer, candidate: string, key: string, secret: string, epoch = Math.floor(Date.now() / 1000)) {
  const sha = createHash('sha256').update(file).digest('hex');
  const signature = createHmac('sha256', secret).update(`${epoch}\n${candidate}\n${sha}`).digest('hex');
  return {
    'X-Portal-Key': key,
    'X-Portal-Timestamp': String(epoch),
    'X-Portal-Candidate': candidate,
    'X-Portal-Content-Sha256': sha,
    'X-Portal-Signature': signature,
  };
}
