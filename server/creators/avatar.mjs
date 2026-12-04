export function creatorAvatar(value){
 if(typeof value!=='string'||value.length>87384||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))return null;
 const image=Buffer.from(value,'base64');
 if(image.length<30||image.length>65536||image.toString('base64')!==value||
    image.toString('ascii',0,4)!=='RIFF'||image.toString('ascii',8,12)!=='WEBP'||
    image.readUInt32LE(4)!==image.length-8)return null;
 const format=image.toString('ascii',12,16);
 let width,height;
 if(format==='VP8 '&&image[23]===157&&image[24]===1&&image[25]===42){
  width=image.readUInt16LE(26)&0x3fff;
  height=image.readUInt16LE(28)&0x3fff;
 }else if(format==='VP8L'&&image[20]===47){
  const bits=image.readUInt32LE(21);
  width=(bits&0x3fff)+1;
  height=((bits>>>14)&0x3fff)+1;
 }else if(format==='VP8X'&&!(image[20]&2)){
  width=image.readUIntLE(24,3)+1;
  height=image.readUIntLE(27,3)+1;
 }
 return width===256&&height===256?image:null;
}
