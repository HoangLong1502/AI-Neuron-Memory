/**
 * Example NeuroGraph plugin — copy to <project>/.neurograph/plugins/
 */
export default {
  id: "example-tagger",
  name: "Example Tagger",
  version: "1.0.0",
  register(api) {
    api.registerAnalyzer({
      id: "tag-controllers",
      afterAnalyze(analysis) {
        if (analysis.roles.includes("controller")) {
          analysis.responsibilities = [
            ...analysis.responsibilities,
            "HTTP boundary — keep thin",
          ];
        }
        return analysis;
      },
    });
  },
};
