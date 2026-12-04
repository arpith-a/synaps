/**
 * workflowDiscoveryPrompt.js
 *
 * Builds the LLM prompt for Ollama workflow discovery.
 * Kept in a dedicated file so route handlers stay clean.
 */

/**
 * Build the initial discovery prompt with provenance awareness.
 *
 * @param {Array} safeEvents - Preprocessed, redacted, truncated events
 * @returns {string} The full prompt string
 */
function buildDiscoveryPrompt(safeEvents) {
  const eventsJson = JSON.stringify(safeEvents, null, 2);

  return `You are a workflow discovery engine.

You receive chronological activity events collected from authorized applications and user browser interactions.

Your job is to identify the meaningful workflow represented by those events.

Analyze the actual evidence. Use application names, event types, timestamps, URLs, page titles, structured metadata, document information, email information, CRM information, and other available context.

Rules:
1. Do not invent actions that are not supported by the supplied activity data.
2. Do not assume that an API integration already exists.
3. Identify what integrations WOULD BE REQUIRED to automate the discovered workflow later.
4. Distinguish between actions that were actually observed and integrations that would be needed for future automation.
5. Never invent credentials, tokens, API keys, or authentication information.
6. Each action must reference the sourceEventIds that support it.
7. Assign a confidence score between 0 and 1 indicating how strongly the events support the workflow.
8. Understand event provenance:
   - eventKind="user_activity" (e.g. source="chrome_extension") indicates an observed human interaction.
   - eventKind="application_data" (e.g. source="gmail_api" or "salesforce_api") indicates contextual data retrieved through authorized APIs.
   - Do not claim the user performed an action solely because application_data exists. Use application_data to understand business context, records, and data flows involved in the workflow.
   - Use user_activity events as evidence of actual observed user interactions.

CRITICAL OUTPUT FORMAT RULES:
- Return valid JSON only. Do not return Markdown. Do not return explanations before or after the JSON.
- Return ONE FLAT JSON object with the fields listed below at the TOP LEVEL.
- DO NOT wrap your response in any container object. Specifically, DO NOT use any of these patterns:
  {"workflow": {...}}     FORBIDDEN
  {"result": {...}}       FORBIDDEN
  {"data": {...}}         FORBIDDEN
  {"response": {...}}     FORBIDDEN
  {"workflows": [...]}    FORBIDDEN
  {"output": {...}}       FORBIDDEN
- The very first key in your JSON must be "name".

Return exactly this JSON structure (replace placeholder values with real analysis):

{
  "name": "Short workflow name",
  "description": "What this workflow accomplishes",
  "trigger": {
    "application": "App that starts the workflow",
    "event": "event_type_that_triggers",
    "description": "Description of the trigger"
  },
  "actions": [
    {
      "order": 1,
      "application": "AppName",
      "action": "action_name",
      "description": "What this step does",
      "sourceEventIds": ["id-of-supporting-event"]
    }
  ],
  "applications": ["App1", "App2"],
  "requiredIntegrations": [
    {
      "application": "AppName",
      "capability": "what_is_needed",
      "preferredMethod": "api"
    }
  ],
  "dataFlow": [
    {
      "from": "App1",
      "to": "App2",
      "data": "what data moves"
    }
  ],
  "confidence": 0.85,
  "sourceEventIds": ["all", "supporting", "event", "ids"]
}

Remember: The output must be ONE flat JSON object. "name" must be the first key. Do not wrap it in any container.

Here are the activity events to analyze:

${eventsJson}`;
}

/**
 * Build the retry prompt when the first attempt returned invalid JSON.
 *
 * @param {Array} safeEvents - Same preprocessed events
 * @returns {string} The retry prompt string
 */
function buildRetryPrompt(safeEvents) {
  const eventsJson = JSON.stringify(safeEvents, null, 2);

  return `Your previous response was invalid JSON. Return ONLY one valid JSON object. Do not use Markdown fences. Do not provide explanation.

CRITICAL: Return ONE FLAT JSON object. DO NOT wrap it in {"workflow": {...}} or {"result": {...}} or any container.

The very first key must be "name".

You must analyze these activity events and return a workflow discovery result.

Understand event provenance:
- eventKind="user_activity" indicates an observed interaction.
- eventKind="application_data" indicates contextual data from an authorized API.
- Use application_data for context, and user_activity for evidence of observed user actions.

Return exactly this JSON structure:

{
  "name": "Short workflow name",
  "description": "What this workflow accomplishes",
  "trigger": {
    "application": "App that starts the workflow",
    "event": "event_type_that_triggers",
    "description": "Description of the trigger"
  },
  "actions": [
    {
      "order": 1,
      "application": "AppName",
      "action": "action_name",
      "description": "What this step does",
      "sourceEventIds": ["id-of-supporting-event"]
    }
  ],
  "applications": ["App1", "App2"],
  "requiredIntegrations": [
    {
      "application": "AppName",
      "capability": "what_is_needed",
      "preferredMethod": "api"
    }
  ],
  "dataFlow": [
    {
      "from": "App1",
      "to": "App2",
      "data": "what data moves"
    }
  ],
  "confidence": 0.85,
  "sourceEventIds": ["all", "supporting", "event", "ids"]
}

Here are the activity events:

${eventsJson}`;
}

/**
 * Build a corrective retry prompt when JSON was valid but failed schema validation.
 * This is different from buildRetryPrompt which handles invalid JSON syntax.
 *
 * @param {Array} safeEvents - Same preprocessed events
 * @param {string[]} validationErrors - Safe validation error messages (no user data)
 * @returns {string} The corrective retry prompt
 */
function buildSchemaRetryPrompt(safeEvents, validationErrors) {
  const eventsJson = JSON.stringify(safeEvents, null, 2);
  const errorList = validationErrors.map((e) => `- ${e}`).join('\n');

  return `Your previous response was valid JSON but failed schema validation with these errors:

${errorList}

Please fix these errors and return the corrected JSON.

CRITICAL RULES:
1. Return ONE FLAT JSON object with all required fields at the TOP LEVEL.
2. DO NOT wrap the object in {"workflow": {...}}, {"result": {...}}, {"data": {...}}, or any container.
3. The very first key must be "name" (a non-empty string).
4. "trigger" must be an object with "application", "event", "description".
5. "actions" must be a non-empty array. Each action needs "order" (number), "application" (string), "action" (string), "description" (string), "sourceEventIds" (array).
6. "confidence" must be a number between 0 and 1.
7. "sourceEventIds" must be an array of event IDs that support this workflow.
8. "applications" and "requiredIntegrations" should be arrays.

Required structure:
{
  "name": "...",
  "description": "...",
  "trigger": { "application": "...", "event": "...", "description": "..." },
  "actions": [{ "order": 1, "application": "...", "action": "...", "description": "...", "sourceEventIds": ["..."] }],
  "applications": ["..."],
  "requiredIntegrations": [{ "application": "...", "capability": "...", "preferredMethod": "..." }],
  "dataFlow": [{ "from": "...", "to": "...", "data": "..." }],
  "confidence": 0.85,
  "sourceEventIds": ["..."]
}

Here are the activity events to re-analyze:

${eventsJson}`;
}

module.exports = {
  buildDiscoveryPrompt,
  buildRetryPrompt,
  buildSchemaRetryPrompt,
};
