# Engineering walkthrough

## Reproduce the comparison

Use the [README setup](README.md) to start the bundled demo and run the checks.

Change a threshold on the held-out sample and inspect the alert count, missed cases, and change in precision and recall.

## Verify the result

Reconcile TP, TN, FP, and FN to the scored population. An empty alert set must stay understandable when precision has no denominator.

## Explain the tradeoff

Threshold tradeoffs depend on the cost balance and event prevalence. Selecting the threshold on the same slice used for final evaluation biases the estimate.
