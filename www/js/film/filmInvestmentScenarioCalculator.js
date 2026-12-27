// Task 194 extension: transparent scenario arithmetic; never a hit/flop oracle.
export function validateForecastScenarios(scenarios) {
  const errors = [];
  if (!Array.isArray(scenarios) || scenarios.length < 2) return { ok:false, errors:["at least two scenarios are required"] };
  let total = 0;
  for (const [i, s] of scenarios.entries()) {
    if (!s || typeof s !== "object") { errors.push(`scenario ${i} must be an object`); continue; }
    if (typeof s.label !== "string" || !s.label.trim()) errors.push(`scenario ${i} needs a label`);
    if (!Number.isFinite(s.probability) || s.probability < 0 || s.probability > 1) errors.push(`scenario ${i} probability must be between 0 and 1`);
    if (!Number.isFinite(s.outcomeValue)) errors.push(`scenario ${i} outcomeValue must be finite`);
    if (Number.isFinite(s.probability)) total += s.probability;
  }
  if (Math.abs(total - 1) > 0.000001) errors.push("scenario probabilities must sum to 1");
  return { ok:errors.length===0, errors };
}

export function summarizeForecastScenarios(scenarios, validation = {}) {
  const checked = validateForecastScenarios(scenarios);
  if (!checked.ok) return { ok:false, errors:checked.errors, summary:null };
  const expectedValue = scenarios.reduce((sum, s) => sum + s.probability * s.outcomeValue, 0);
  const ordered = [...scenarios].sort((a,b)=>b.probability-a.probability);
  const sampleSize = Number.isInteger(validation.sampleSize) && validation.sampleSize >= 0 ? validation.sampleSize : 0;
  const brierScore = Number.isFinite(validation.brierScore) && validation.brierScore >= 0 ? validation.brierScore : null;
  const calibrationStatus = sampleSize < 30 || brierScore === null
    ? "insufficient-validation"
    : brierScore <= 0.20 ? "better-calibrated-on-supplied-validation"
    : "calibration-needs-improvement";
  return { ok:true, errors:[], summary:{
    expectedValue,
    mostLikelyScenario: ordered[0].label,
    outcomeRange:{minimum:Math.min(...scenarios.map(s=>s.outcomeValue)),maximum:Math.max(...scenarios.map(s=>s.outcomeValue))},
    calibration:{status:calibrationStatus,sampleSize,brierScore},
    limitations:["scenario probabilities are assumptions unless empirically calibrated","expected value is not a guaranteed outcome","unmodelled events can change results"]
  }};
}

export function calculateFilmEconomics(input) {
  const errors=[];
  for (const key of ["productionBudget","marketingCost","ticketsSold","averageTicketPrice","producerShare"]) {
    if (!Number.isFinite(input?.[key]) || input[key] < 0) errors.push(`${key} must be a non-negative number`);
  }
  if (Number.isFinite(input?.producerShare) && input.producerShare > 1) errors.push("producerShare must be between 0 and 1");
  if (errors.length) return {ok:false,errors,result:null};
  const theatricalGross=input.ticketsSold*input.averageTicketPrice;
  const producerTheatricalReceipts=theatricalGross*input.producerShare;
  const totalCost=input.productionBudget+input.marketingCost;
  const netBeforeOtherRevenue=producerTheatricalReceipts-totalCost;
  const breakEvenTickets=input.averageTicketPrice*input.producerShare>0
    ? totalCost/(input.averageTicketPrice*input.producerShare) : null;
  return {ok:true,errors:[],result:{theatricalGross,producerTheatricalReceipts,totalCost,netBeforeOtherRevenue,breakEvenTickets,disclaimer:"Illustrative arithmetic only. Actual settlements, taxes, exhibitor/distributor terms, ancillary revenue, financing costs, and audience demand may differ."}};
}
