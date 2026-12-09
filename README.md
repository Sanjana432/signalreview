# SignalReview

SignalReview lets a finance operations team compare transaction exception thresholds. It reports workload, precision, recall, and the rules that contributed to each decision. A deterministic fictional dataset makes the comparison repeatable.

## Run

Use Node.js 24 or later. The TypeScript engine and HTTP service use the standard library.

~~~sh
node app.ts serve
node app.ts demo 45 holdout
node app.ts demo 60 calibration
node --test
~~~

Open [the evaluation dashboard](http://127.0.0.1:8209/). Start with a threshold of 45. Inspect false alerts and missed exceptions, then select a different threshold on the workload chart. Compare the counts on the same labeled cohort. A threshold of 101 flags no transactions.

## Evaluate labeled input

Save a JSON array and use `node app.ts evaluate transactions.json 45`.

~~~json
[
  {"id":"example-1","amountCents":14500,"typicalCents":4200,"attempts":3,"newPayee":true,"exception":true}
]
~~~

The input supports up to 2,000 rows and 512 KiB. Amounts are positive whole cents. Attempts must be at least one. Each row provides its own observed outcome using the exception boolean.

## Method

The four rules add points for an amount at least triple the typical value, repeated attempts, a new payee, or an amount of at least $500. A score at or above the selected threshold goes to review. Precision is the confirmed exception share of routed reviews. Recall is the routed share of all labeled exceptions. A ratio with no denominator is undefined.

The first 240 fictional transactions form a calibration cohort and the last 160 form a held-out cohort. Their labels are generated before features and overlap both classes. The rule weights are fixed, and changing a threshold does not fit or alter the sample. These results illustrate review tradeoffs on fictional data.

[Engineering walkthrough](ENGINEERING.md) covers a reproducible comparison, the expected evidence, and the model boundary.
