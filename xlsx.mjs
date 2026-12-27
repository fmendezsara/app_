const escape=value=>String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const xml=body=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+body;
const crcTable=Array.from({length:256},(_,n)=>{
  for(let k=0;k<8;k++) n=(n&1)?(0xedb88320^(n>>>1)):(n>>>1);
  return n;
});
function zip(entries) {
  const local=[], central=[];
  let offset=0, size=0;
  for(const [name,source] of Object.entries(entries)) {
    const bytes=Buffer.from(source), title=Buffer.from(name);
    let crc=0xffffffff;
    for(const byte of bytes) crc=crcTable[(crc^byte)&255]^(crc>>>8);
    crc=(crc^0xffffffff)>>>0;
    const header=Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20,4); header.writeUInt16LE(33,12);
    header.writeUInt32LE(crc,14); header.writeUInt32LE(bytes.length,18); header.writeUInt32LE(bytes.length,22); header.writeUInt16LE(title.length,26);
    const entry=Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(20,4);
    header.copy(entry,6,4,30); entry.writeUInt32LE(offset,42);
    local.push(header,title,bytes); central.push(entry,title);
    offset+=header.length+title.length+bytes.length; size+=entry.length+title.length;
  }
  const end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(central.length/2,8); end.writeUInt16LE(central.length/2,10);
  end.writeUInt32LE(size,12); end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,...central,end]);
}
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pk='http://schemas.openxmlformats.org/package/2006/relationships';
const relationship=(id,type,file)=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+file+'"/>';
function col(index) {
  let result='';
  for(let n=index+1;n>0;n=Math.floor((n-1)/26)) result=String.fromCharCode(65+(n-1)%26)+result;
  return result;
}
export function workbook(name,columns,rows) {
  const style={date:2,clp:3,percent:4};
  const body=[columns.map(x=>x[0]),...rows.map(row=>columns.map(([,key])=>row[key]))];
  const cells=body.map((row,index)=>'<row r="'+(index+1)+'">'+row.map((value,j)=>{
    if(value===undefined||value===null) return '';
    const ref=col(j)+(index+1), format=index?style[columns[j][2]]||0:1;
    const cell='<c r="'+ref+'" s="'+format+'"';
    if(index&&format===2&&typeof value==='string') value=Date.parse(value+'T00:00:00Z')/86400000+25569;
    if(typeof value==='number'&&Number.isFinite(value)) return cell+'><v>'+value+'</v></c>';
    return cell+' t="inlineStr"><is><t xml:space="preserve">'+escape(value)+'</t></is></c>';
  }).join('')+'</row>').join('');
  const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  return zip({
    '[Content_Types].xml':xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+mime+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+mime+'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="'+mime+'styles+xml"/></Types>'),
    '_rels/.rels':xml('<Relationships xmlns="'+pk+'">'+relationship('rId1','officeDocument','xl/workbook.xml')+'</Relationships>'),
    'xl/workbook.xml':xml('<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="'+escape(name.slice(0,31))+'" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels':xml('<Relationships xmlns="'+pk+'">'+relationship('rId1','worksheet','worksheets/sheet1.xml')+relationship('rId2','styles','styles.xml')+'</Relationships>'),
    'xl/styles.xml':xml('<styleSheet xmlns="'+main+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF163C38"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'),
    'xl/worksheets/sheet1.xml':xml('<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+columns.length+'" width="22" customWidth="1"/></cols><sheetData>'+cells+'</sheetData><autoFilter ref="A1:'+col(columns.length-1)+body.length+'"/></worksheet>'),
  });
}
