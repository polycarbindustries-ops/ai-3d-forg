import test from "node:test";
import assert from "node:assert/strict";
// Task 95: provider-terms-compliance. Deterministic, draft-only policy test.
export function assessProviderTerms({officialApi=false,commercialUse=false,trainingUse=false,termsReviewed=false}={}){if(!officialApi||!termsReviewed)return {allowed:false,reason:'official-api-and-reviewed-terms-required'};if(commercialUse!==true&&commercialUse!==false)return {allowed:false};if(trainingUse)return {allowed:false,reason:'training-use-needs-separate-review'};return {allowed:true,requiresPeriodicReview:true}}
test("Task 95 policy contract",()=>{assert.equal(assessProviderTerms({officialApi:true,termsReviewed:true}).allowed,true);assert.equal(assessProviderTerms({officialApi:false,termsReviewed:true}).allowed,false);});
