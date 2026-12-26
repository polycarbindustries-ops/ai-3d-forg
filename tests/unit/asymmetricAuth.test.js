import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync} from "node:crypto";
import {loadAsymmetricIssuerConfig,loadAsymmetricVerifierConfig} from "../../server/security/asymmetricAuthConfig.js";
import {createRs256JwtAuthenticator} from "../../server/security/rs256JwtAuthenticator.js";
import {issueRs256OwnerToken} from "../../server/security/rs256OwnerTokenIssuer.js";
import {runRs256OwnerTokenIssuer} from "../../scripts/issue-owner-token-rs256.js";
import {createRuntimeAuth} from "../../server/security/runtimeAuth.js";
const pair=generateKeyPairSync("rsa",{modulusLength:2048}),privatePem=pair.privateKey.export({type:"pkcs8",format:"pem"}),publicPem=pair.publicKey.export({type:"spki",format:"pem"});
const env={TITAN_OWNER_SUBJECT:"owner:asymmetric-test",TITAN_AUTH_ISSUER:"titan-issuer",TITAN_AUTH_AUDIENCE:"titan-api",TITAN_AUTH_KEY_ID:"titan-rsa-2026-01",TITAN_AUTH_PRIVATE_KEY_PEM:privatePem,TITAN_AUTH_PUBLIC_KEY_PEM:publicPem,TITAN_AUTH_MAX_LIFETIME_SECONDS:"900"};
const now=1800000000000;
test("issuer and verifier configs expose separate key material",()=>{const i=loadAsymmetricIssuerConfig(env),v=loadAsymmetricVerifierConfig(env);assert.equal(i.privateKey.asymmetricKeyType,"rsa");assert.equal(v.publicKey.asymmetricKeyType,"rsa");assert.equal("privateKey" in v,false);assert.equal("publicKey" in i,false);});
test("RS256 owner token verifies with public key and claims",async()=>{const i=loadAsymmetricIssuerConfig(env),v=loadAsymmetricVerifierConfig(env),token=issueRs256OwnerToken(i,{now,ttlSeconds:300,tokenId:"rs256-jti"}),c=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString());assert.equal(c.sub,env.TITAN_OWNER_SUBJECT);assert.equal(c.iss,env.TITAN_AUTH_ISSUER);assert.equal(c.aud,env.TITAN_AUTH_AUDIENCE);assert.equal(c.exp-c.iat,300);const auth=createRs256JwtAuthenticator(v,{clock:()=>now+1000});assert.deepEqual(await auth({headers:{authorization:`Bearer ${token}`}}),{authenticated:true,subject:env.TITAN_OWNER_SUBJECT});});
test("rejects tampering, wrong kid, wrong algorithm and wrong audience",async()=>{const i=loadAsymmetricIssuerConfig(env),auth=createRs256JwtAuthenticator(loadAsymmetricVerifierConfig(env),{clock:()=>now+1000}),token=issueRs256OwnerToken(i,{now,ttlSeconds:300});const [head,payload,sig]=token.split(".");const alteredPayload=payload.slice(0,-1)+(payload.endsWith("A")?"B":"A");assert.equal(await auth({headers:{authorization:`Bearer ${head}.${alteredPayload}.${sig}`}}),null);const badKid=issueRs256OwnerToken({...i,keyId:"wrong-kid"},{now,ttlSeconds:300});assert.equal(await auth({headers:{authorization:`Bearer ${badKid}`}}),null);const badAud=issueRs256OwnerToken({...i,audience:"other-api"},{now,ttlSeconds:300});assert.equal(await auth({headers:{authorization:`Bearer ${badAud}`}}),null);const p=token.split("."),hs=Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT",kid:env.TITAN_AUTH_KEY_ID})).toString("base64url");assert.equal(await auth({headers:{authorization:`Bearer ${hs}.${p[1]}.${p[2]}`}}),null);});
test("rejects expiry, invalid lifetime, malformed token and weak RSA keys",async()=>{const i=loadAsymmetricIssuerConfig(env),v=loadAsymmetricVerifierConfig(env),expired=issueRs256OwnerToken(i,{now,ttlSeconds:60}),auth=createRs256JwtAuthenticator(v,{clock:()=>now+100000});assert.equal(await auth({headers:{authorization:`Bearer ${expired}`}}),null);assert.throws(()=>issueRs256OwnerToken(i,{now,ttlSeconds:901}),/lifetime/);assert.equal(await auth({headers:{authorization:"Bearer abc.def.ghi"}}),null);const weak=generateKeyPairSync("rsa",{modulusLength:1024});assert.throws(()=>loadAsymmetricVerifierConfig({...env,TITAN_AUTH_PUBLIC_KEY_PEM:weak.publicKey.export({type:"spki",format:"pem"})}),/2048/);});
test("CLI refuses captured output and issues only to interactive terminal",()=>{let out="",err="";const denied=runRs256OwnerTokenIssuer({env,stdout:{isTTY:false,write:v=>out+=v},stderr:{write:v=>err+=v},now});assert.equal(denied,2);assert.equal(out,"");out="";err="";const ok=runRs256OwnerTokenIssuer({env,stdout:{isTTY:true,write:v=>out+=v},stderr:{write:v=>err+=v},now});assert.equal(ok,0);assert.equal(out.trim().split(".").length,3);assert.doesNotMatch(err,/eyJ/);});

test("runtime auth selects RS256 mode and requires only the public key",async()=>{
 const verifierEnv={TITAN_AUTH_MODE:"RS256",TITAN_OWNER_SUBJECT:env.TITAN_OWNER_SUBJECT,TITAN_AUTH_ISSUER:env.TITAN_AUTH_ISSUER,TITAN_AUTH_AUDIENCE:env.TITAN_AUTH_AUDIENCE,TITAN_AUTH_KEY_ID:env.TITAN_AUTH_KEY_ID,TITAN_AUTH_PUBLIC_KEY_PEM:publicPem,TITAN_AUTH_MAX_LIFETIME_SECONDS:"900"};
 const runtime=createRuntimeAuth(verifierEnv,{clock:()=>now+1000});
 const token=issueRs256OwnerToken(loadAsymmetricIssuerConfig(env),{now,ttlSeconds:300});
 assert.equal(runtime.ownerSubject,env.TITAN_OWNER_SUBJECT);
 assert.deepEqual(await runtime.authenticate({headers:{authorization:`Bearer ${token}`}}),{authenticated:true,subject:env.TITAN_OWNER_SUBJECT});
 assert.throws(()=>createRuntimeAuth({...verifierEnv,TITAN_AUTH_PUBLIC_KEY_PEM:undefined}),/PUBLIC_KEY/);
 assert.throws(()=>createRuntimeAuth({...verifierEnv,TITAN_AUTH_MODE:"HS512"}),/RS256 or HS256/);
});
