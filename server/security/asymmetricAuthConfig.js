import { createPrivateKey, createPublicKey } from "node:crypto";
function pemValue(value) { return typeof value === "string" ? value.replace(/\\n/g, "\n").trim() : ""; }
function common(env) {
  const ownerSubject=env.TITAN_OWNER_SUBJECT?.trim(), issuer=env.TITAN_AUTH_ISSUER?.trim(), audience=env.TITAN_AUTH_AUDIENCE?.trim(), keyId=env.TITAN_AUTH_KEY_ID?.trim();
  const missing=[["TITAN_OWNER_SUBJECT",ownerSubject],["TITAN_AUTH_ISSUER",issuer],["TITAN_AUTH_AUDIENCE",audience],["TITAN_AUTH_KEY_ID",keyId]].filter(([,v])=>!v).map(([k])=>k);
  if(missing.length) throw new Error(`Asymmetric authentication disabled: missing configuration: ${missing.join(", ")}.`);
  if(ownerSubject==="*"||ownerSubject.length>200) throw new Error("TITAN_OWNER_SUBJECT must be exact.");
  if(issuer.length>500||audience.length>500||keyId.length>128) throw new Error("Authentication metadata is too long.");
  const maxTokenLifetimeSeconds=Number(env.TITAN_AUTH_MAX_LIFETIME_SECONDS||900);
  if(!Number.isInteger(maxTokenLifetimeSeconds)||maxTokenLifetimeSeconds<60||maxTokenLifetimeSeconds>900) throw new Error("TITAN_AUTH_MAX_LIFETIME_SECONDS must be 60–900.");
  return {ownerSubject,issuer,audience,keyId,maxTokenLifetimeSeconds,clockSkewSeconds:30};
}
export function loadAsymmetricVerifierConfig(env=process.env) {
  const base=common(env), pem=pemValue(env.TITAN_AUTH_PUBLIC_KEY_PEM);
  if(!pem) throw new Error("Missing TITAN_AUTH_PUBLIC_KEY_PEM.");
  if(!pem.includes("-----BEGIN PUBLIC KEY-----") || pem.includes("PRIVATE KEY")) throw new Error("TITAN_AUTH_PUBLIC_KEY_PEM must contain public-key PEM only; never place a private key in the API environment.");
  let publicKey; try{publicKey=createPublicKey(pem);}catch{throw new Error("Invalid TITAN_AUTH_PUBLIC_KEY_PEM.");}
  if(publicKey.asymmetricKeyType!=="rsa"||(publicKey.asymmetricKeyDetails?.modulusLength??0)<2048) throw new Error("Public key must be RSA 2048 bits or stronger.");
  return Object.freeze({...base,publicKey});
}
export function loadAsymmetricIssuerConfig(env=process.env) {
  const base=common(env), pem=pemValue(env.TITAN_AUTH_PRIVATE_KEY_PEM);
  if(!pem) throw new Error("Missing TITAN_AUTH_PRIVATE_KEY_PEM.");
  let privateKey; try{privateKey=createPrivateKey(pem);}catch{throw new Error("Invalid TITAN_AUTH_PRIVATE_KEY_PEM.");}
  if(privateKey.asymmetricKeyType!=="rsa"||(privateKey.asymmetricKeyDetails?.modulusLength??0)<2048) throw new Error("Private key must be RSA 2048 bits or stronger.");
  return Object.freeze({...base,privateKey});
}
