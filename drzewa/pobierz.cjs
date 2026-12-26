// Optional source retrieval. The game and project build already include the processed firs.
// Run manually to rebuild the mesh pack from the two original Poly Haven glTF items.
"use strict";
const fs=require("node:fs"),path=require("node:path"),{createHash}=require("node:crypto");
const {execFileSync}=require("node:child_process");
const medium="fir_sapling_medium",large="fir_tree_01";
const root="https://dl.polyhaven.org/file/ph-assets/Models/";
const assets=[
  [medium+".gltf","gltf/1k/"+medium+"/"+medium+"_1k.gltf","2E80CD49D716C99BDEAD5A42AA6441E89443044D9A0EDC31B56B5DBF87FC41DE"],
  [large+".gltf","gltf/1k/"+large+"/"+large+"_1k.gltf","72E49EEFB4ED4DB6A8CA5E17FB10980F8463DD300D94589AC774CDE95ADE7709"],
  [medium+".bin","gltf/8k/"+medium+"/"+medium+".bin","E3F3FABCAA1BACFC8B1FECA5E6500B13C63A0E45CD812E663D01D31B042D73B1"],
  ["fir_c.bin","gltf/8k/"+large+"/"+large+".bin","9C21B774C1F6470D393E420C40282BFDC210533224CA1A4B8A4D0B67D7874561","445212268-478462203"],
  ...[
    ["branches_diff","A5D25150BA1BEE10008C039F98AA3C73B4477A404D6715C511CA9B5B0F4A9077"],
    ["twigs_diff","DB1113D37D68D960B84EB14CE67A4022D02BF10D6F0C078D689063F6296EAA1D"],
    ["twigs_alpha","1F0607DD457C32406717DAFFE5049B1D2248C497589C83795C623C5E8B03E542"]
  ].map(([kind,hash])=>{
    const name=medium+"_"+kind+"_1k.jpg";
    return [name,"jpg/1k/"+medium+"/"+name,hash];
  })
];
for(const [name,url,hash,range] of assets){
  const file=path.join(__dirname,name),exists=fs.existsSync(file);
  const bytes=exists?fs.readFileSync(file):execFileSync(process.platform==="win32"?"curl.exe":"curl",
      ["--fail","-sSL","--proto","=https","--max-filesize","80000000","--max-time","240",
      ...(range?["--range",range]:[]),root+url],{maxBuffer:80000000,windowsHide:true});
  if(createHash("sha256").update(bytes).digest("hex").toUpperCase()!==hash)
    throw Error("SHA-256 mismatch: "+name);
  if(!exists)fs.writeFileSync(file,bytes,{flag:"wx"});
  console.log("OK",name);
}
