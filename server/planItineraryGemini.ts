export interface PlanItineraryCandidate {
  id: string;
  name: string;
  categoryGroup: string;
  subCategory: string;
  detourKm: number;
  detourMins: number;
  distanceAlongRouteKm: number;
}

export interface PlanItineraryPayload {
  preferences: {
    originName?: string;
    destinationName?: string;
    departureDate?: string;
    departureTime?: string;
    vehicleType?: string;
    durationPreset?: string;
    customDays?: number;
    travellers?: number;
    budget?: string;
    interests?: string[];
    maxDetourKm?: number;
    maxDetourMins?: number;
  };
  distanceKm: number;
  durationMins: number;
  candidates: PlanItineraryCandidate[];
}

export interface PlanItineraryResponse {
  stopIds: string[];
  summary?: string;
  model: string;
}

function buildPrompt(payload: PlanItineraryPayload): string {
  const { preferences, distanceKm, durationMins, candidates } = payload;
  const trimmed = candidates.slice(0, 60);

  return [
    'You are a practical road-trip planner. Choose the best ordered stops strictly from the provided real OpenStreetMap candidates.',
    'Rules:',
    '- Return ONLY candidate IDs from the list below. Never invent new places or IDs.',
    '- Order stops chronologically along the route by distanceAlongRouteKm.',
    '- Respect maxDetourKm, maxDetourMins, vehicleType (bikes need shorter detours and tighter spacing), budget, and interests.',
    '- Include a balanced mix of attractions/nature/viewpoints matching interests, one meal stop if available, and one fuel stop if distanceKm >= 120 (or >= 90 for bike).',
    '- Choose between 3 and 8 stops depending on trip duration.',
    '',
    `Trip: ${preferences.originName || 'Start'} -> ${preferences.destinationName || 'Destination'}`,
    `Base route: ${distanceKm} km, ~${durationMins} min`,
    `Departure: ${preferences.departureDate || ''} ${preferences.departureTime || ''}`,
    `Vehicle: ${preferences.vehicleType || 'car'} | Duration: ${preferences.durationPreset || '1_day'} (customDays=${preferences.customDays || 1})`,
    `Travellers: ${preferences.travellers || 2} | Budget: ${preferences.budget || 'moderate'}`,
    `Interests: ${(preferences.interests || []).join(', ') || 'general sightseeing'}`,
    `Detour limits: max ${preferences.maxDetourKm ?? 25} km, max ${preferences.maxDetourMins ?? 45} min`,
    '',
    'Candidates (JSON):',
    JSON.stringify(trimmed)
  ].join('\n');
}

function extractJsonTextFromInteraction(data: any): string | null {
  if (typeof data?.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const steps = Array.isArray(data?.steps) ? data.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      const textBlock = step.content.find((c: any) => c?.type === 'text' && typeof c.text === 'string');
      if (textBlock?.text) return textBlock.text.trim();
    }
  }
  const outputs = Array.isArray(data?.outputs) ? data.outputs : [];
  for (let i = outputs.length - 1; i >= 0; i--) {
    if (typeof outputs[i]?.text === 'string' && outputs[i].text.trim()) {
      return outputs[i].text.trim();
    }
  }
  return null;
}

export async function planItineraryWithGemini(
  payload: PlanItineraryPayload,
  apiKey: string,
  model = 'gemini-3.6-flash'
): Promise<PlanItineraryResponse> {
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server');
  }
  if (!payload || !Array.isArray(payload.candidates) || payload.candidates.length === 0) {
    return { stopIds: [], model };
  }

  const validIds = new Set(payload.candidates.map((c) => c.id));

  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      input: buildPrompt(payload),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            stopIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Ordered IDs of selected stops from the provided candidates.'
            },
            summary: {
              type: 'string',
              description: 'One short sentence describing the curated route.'
            }
          },
          required: ['stopIds']
        }
      }
    })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = await response.json();
  const rawText = extractJsonTextFromInteraction(data);
  if (!rawText) {
    throw new Error('Gemini returned no text output');
  }

  const parsed = JSON.parse(rawText);
  const stopIds: string[] = Array.isArray(parsed?.stopIds)
    ? parsed.stopIds.filter((id: unknown): id is string => typeof id === 'string' && validIds.has(id))
    : [];

  return {
    stopIds,
    summary: typeof parsed?.summary === 'string' ? parsed.summary : undefined,
    model
  };
}
