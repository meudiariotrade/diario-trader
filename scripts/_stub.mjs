globalThis.fetch=async(u)=>new Response('{"detalhe":"gemini respondeu 429"}',{status:String(u).includes('so=')?404:503});
