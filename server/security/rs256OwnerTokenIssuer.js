import { randomUUID, sign as signSignature } from "node:crypto";
const encode=(v)=>Buffer.from(JSON.stringify(v)).toString("base64url");
export function issueRs256OwnerToken(config,{now=Date.now(),ttlSeconds=300,tokenId=randomUUID()}={}) {
 if(!config?.privateKey||config.privateKey.asymmetricKeyType!=="rsa"||(config.privateKey.asymmetricKeyDetails?.modulusLength??0)<2048||typeof config.ownerSubject!=="string"||!config.ownerSubject.trim()||config.ownerSubject.trim()==="*"||typeof config.issuer!=="string"||!config.issuer.trim()||typeof config.audience!=="string"||!config.audience.trim()||typeof config.keyId!=="string"||!config.keyId||!Number.isInteger(config.maxTokenLifetimeSeconds)||config.maxTokenLifetimeSeconds<60||config.maxTokenLifetimeSeconds>900)throw new TypeError("Validated RS256 issuer configuration required.");
 if(!Number.isInteger(ttlSeconds)||ttlSeconds<60||ttlSeconds>config.maxTokenLifetimeSeconds)throw new RangeError("Token lifetime must be 60 seconds through configured maximum.");
 if(!Number.isSafeInteger(now)||now<=0)throw new TypeError("Valid timestamp required.");
 if(typeof tokenId!=="string"||!tokenId.trim()||tokenId.length>200)throw new TypeError("Valid token ID required.");
 const iat=Math.floor(now/1000),header=encode({alg:"RS256",typ:"JWT",kid:config.keyId}),payload=encode({sub:config.ownerSubject.trim(),iss:config.issuer.trim(),aud:config.audience.trim(),iat,exp:iat+ttlSeconds,jti:tokenId}),input=`${header}.${payload}`;
 return `${input}.${signSignature("RSA-SHA256",Buffer.from(input,"ascii"),config.privateKey).toString("base64url")}`;
}
