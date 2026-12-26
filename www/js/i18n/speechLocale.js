// Task 167: speech-transcription-locale-contract. Pure policy foundation; no provider calls or training.
function validateSpeechLocale({locale,consent=false,audioDurationSeconds=0}={}){const errors=[];if(!locale)errors.push("locale_required");if(!consent)errors.push("explicit_audio_consent_required");if(!Number.isFinite(audioDurationSeconds)||audioDurationSeconds<=0||audioDurationSeconds>600)errors.push("duration_out_of_bounds");return {valid:errors.length===0,errors};}
module.exports = { validateSpeechLocale };
