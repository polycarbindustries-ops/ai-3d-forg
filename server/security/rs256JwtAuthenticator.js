import { verify as verifySignature } from "node:crypto";
const MAX=8192, B64=/^[A-Za-z0-9_-]+$/;
function decode(s){if(typeof s!=="string"||!s||!B64.test(s))throw Error("encoding");return Buffer.from(s,"base64url");}
function parse(s){const v=JSON.parse(decode(s).toString("utf8"));if(!v||typeof v!=="object"||Array.isArray(v))throw Error("claims");return v;}
function bearer(ctx){const v=ctx?.headers?.authorization;if(typeof v!=="string"||v.length>MAX+7)return null;const m=v.match(/^Bearer ([A-Za-z0-9_.-]+)$/);return m&&m[1].length<=MAX?m[1]:null;}
export function createRs256JwtAuthenticator(config,{clock=()=>Date.now()}={}) {
 if(!config?.publicKey||config.publicKey.asymmetricKeyType!=="rsa"||(config.publicKey.asymmetricKeyDetails?.modulusLength??0)<2048||!config.keyId||typeof config.issuer!=="string"||typeof config.audience!=="string"||!Number.isInteger(config.maxTokenLifetimeSeconds)||config.maxTokenLifetimeSeconds<60||config.maxTokenLifetimeSeconds>900) throw new TypeError("Validated RS256 verifier configuration required.");
 return async function authenticate(context){
  try{
   const token=bearer(context);if(!token)return null;const p=token.split(".");if(p.length!==3||p.some(x=>!x))return null;
   const h=parse(p[0]),c=parse(p[1]);if(h.alg!=="RS256"||h.typ!=="JWT"||h.kid!==config.keyId||Object.keys(h).some((key)=>!["alg","typ","kid"].includes(key)))return null;
   if(!verifySignature("RSA-SHA256",Buffer.from(`${p[0]}.${p[1]}`,"ascii"),config.publicKey,decode(p[2])))return null;
   const now=Math.floor(clock()/1000),skew=Number.isInteger(config.clockSkewSeconds)?Math.min(Math.max(config.clockSkewSeconds,0),60):30;
   if(typeof c.sub!=="string"||!c.sub.trim()||c.sub.length>200||c.iss!==config.issuer||!(c.aud===config.audience||(Array.isArray(c.aud)&&c.aud.includes(config.audience)))||!Number.isInteger(c.iat)||!Number.isInteger(c.exp)||c.exp<=c.iat||c.exp-c.iat>config.maxTokenLifetimeSeconds||c.iat>now+skew||c.exp<=now-skew||(c.nbf!==undefined&&(!Number.isInteger(c.nbf)||c.nbf>now+skew)))return null;
   return Object.freeze({authenticated:true,subject:c.sub});
  }catch{return null;}
 };
}
