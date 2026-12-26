#!/usr/bin/env node
import {pathToFileURL} from "node:url";
import {loadAsymmetricIssuerConfig} from "../server/security/asymmetricAuthConfig.js";
import {issueRs256OwnerToken} from "../server/security/rs256OwnerTokenIssuer.js";
export function runRs256OwnerTokenIssuer({env=process.env,stdout=process.stdout,stderr=process.stderr,now=Date.now()}={}) {
 if(!stdout.isTTY){stderr.write("Refusing redirected or captured token output. Use a trusted interactive terminal.\\n");return 2;}
 let config;try{config=loadAsymmetricIssuerConfig(env);}catch(e){stderr.write(`${e.message}\\n`);return 2;}
 const ttlSeconds=env.TITAN_OWNER_TOKEN_TTL_SECONDS===undefined?300:Number(env.TITAN_OWNER_TOKEN_TTL_SECONDS);
 let token;try{token=issueRs256OwnerToken(config,{now,ttlSeconds});}catch(e){stderr.write(`${e.message}\\n`);return 2;}
 stdout.write(`${token}\\n`);stderr.write("Short-lived RS256 owner token issued. Do not share, save or send it; it expires automatically.\\n");return 0;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.exitCode=runRs256OwnerTokenIssuer();
