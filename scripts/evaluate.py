#!/usr/bin/env python3
"""
RAGAS evaluation against a golden Q&A dataset.

Golden dataset format (JSON):
[
  {
    "question": "What is the company's refund policy?",
    "ground_truth": "Refunds are issued within 30 days of purchase.",
    "source": "policy.pdf"   # optional filter
  },
  ...
]

Usage:
    python scripts/evaluate.py --dataset golden_qa.json
    python scripts/evaluate.py --dataset golden_qa.json --threshold 0.7
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from app.retrieval.generator import get_chain
from app.retrieval.retriever import get_retriever
from app.utils.logger import setup_logging


def run_evaluation(dataset_path: Path, threshold: float = 0.6) -> dict:
    setup_logging()
    chain = get_chain()

    with open(dataset_path) as f:
        dataset = json.load(f)

    questions, answers, ground_truths, contexts = [], [], [], []

    print(f"\nRunning evaluation on {len(dataset)} questions...")
    for i, item in enumerate(dataset):
        q = item["question"]
        gt = item["ground_truth"]
        source_filter = item.get("source")

        result = chain.query(q, filter_source=source_filter)
        answers.append(result.answer)
        questions.append(q)
        ground_truths.append(gt)
        contexts.append([c["text"] for c in result.sources] if result.sources else [""])

        print(f"  [{i+1}/{len(dataset)}] {q[:60]}...")

    # RAGAS evaluation
    try:
        from datasets import Dataset
        from ragas import evaluate
        from ragas.metrics import (
            faithfulness,
            answer_relevancy,
            context_recall,
            context_precision,
        )

        eval_dataset = Dataset.from_dict({
            "question": questions,
            "answer": answers,
            "contexts": contexts,
            "ground_truth": ground_truths,
        })

        scores = evaluate(
            eval_dataset,
            metrics=[faithfulness, answer_relevancy, context_recall, context_precision],
        )

        result_dict = scores.to_pandas().mean().to_dict()
        print("\n--- RAGAS Results ---")
        for metric, score in result_dict.items():
            flag = "PASS" if score >= threshold else "FAIL"
            print(f"  {flag}  {metric}: {score:.3f}  (threshold: {threshold})")

        all_pass = all(v >= threshold for v in result_dict.values())
        print(f"\nOverall: {'PASS' if all_pass else 'FAIL'}")

        if not all_pass:
            sys.exit(1)

        return result_dict

    except ImportError:
        print("RAGAS not installed. Run: pip install ragas datasets")
        sys.exit(1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--threshold", type=float, default=0.6)
    args = parser.parse_args()
    run_evaluation(args.dataset, args.threshold)
