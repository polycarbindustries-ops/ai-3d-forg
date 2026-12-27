import test from "node:test";
import assert from "node:assert/strict";
import { validateForecastScenarios, summarizeForecastScenarios, calculateFilmEconomics } from "../../www/js/film/filmInvestmentScenarioCalculator.js";

test("forecast scenarios require probabilities summing to one",()=>{
 const r=validateForecastScenarios([{label:"low",probability:.2,outcomeValue:-5},{label:"high",probability:.8,outcomeValue:20}]);
 assert.equal(r.ok,true);
 assert.equal(validateForecastScenarios([{label:"low",probability:.2,outcomeValue:0},{label:"high",probability:.2,outcomeValue:1}]).ok,false);
});
test("forecast summary exposes expected value and calibration limits",()=>{
 const r=summarizeForecastScenarios([{label:"low",probability:.25,outcomeValue:-100},{label:"base",probability:.5,outcomeValue:50},{label:"high",probability:.25,outcomeValue:200}],{sampleSize:8});
 assert.equal(r.ok,true);
 assert.equal(r.summary.expectedValue,50);
 assert.equal(r.summary.calibration.status,"insufficient-validation");
});
test("film economics computes transparent break-even arithmetic",()=>{
 const r=calculateFilmEconomics({productionBudget:10000000,marketingCost:2000000,ticketsSold:500000,averageTicketPrice:200,producerShare:.5});
 assert.equal(r.ok,true);
 assert.equal(r.result.theatricalGross,100000000);
 assert.equal(r.result.producerTheatricalReceipts,50000000);
 assert.equal(r.result.breakEvenTickets,120000);
});
test("film economics rejects invalid shares",()=>{
 assert.equal(calculateFilmEconomics({productionBudget:1,marketingCost:1,ticketsSold:1,averageTicketPrice:1,producerShare:2}).ok,false);
});
