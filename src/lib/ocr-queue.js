import { processSubmissionOcr } from "./ocr/pipeline";

const activeJobs = new Set();

/**
 * Dispatch OCR pipeline asynchronously without blocking the Crew upload response,
 * while preventing duplicate concurrent runs for the same submission.
 */
export async function enqueueSubmissionOcr(submissionId, { awaitCompletion = false } = {}) {
  const run = async () => {
    if (activeJobs.has(submissionId)) return null;
    activeJobs.add(submissionId);
    try {
      return await processSubmissionOcr(submissionId);
    } catch (err) {
      console.error(`OCR pipeline error for submission ${submissionId}:`, err);
      return null;
    } finally {
      activeJobs.delete(submissionId);
    }
  };

  if (awaitCompletion) {
    return run();
  }

  queueMicrotask(() => {
    void run();
  });
  return null;
}
