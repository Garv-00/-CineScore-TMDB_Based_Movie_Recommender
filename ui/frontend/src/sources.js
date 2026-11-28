// Single source of truth for retriever metadata (colors, labels, order)
// shared across Pipeline, Network, and App.
export const FINDERS = ["semantic", "tfidf", "bm25", "collaborative"];

export const SOURCE_COLOR = {
  semantic: "#6fa8dc",
  tfidf: "#93c47d",
  bm25: "#b4a7d6",
  collaborative: "#e06666",
};

export const SOURCE_LABEL = {
  semantic: "Similar story",
  tfidf: "Similar keywords",
  bm25: "Plot & full-text",
  collaborative: "Fans also watched",
};

export const MULTI_COLOR = "#d6a645";
