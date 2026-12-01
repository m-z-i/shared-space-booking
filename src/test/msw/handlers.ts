import { http, HttpResponse } from 'msw/http';
import { resourcesFixture } from '../fixtures';

/** Default handlers for the Supabase REST/Auth APIs used in component tests. */
export const handlers = [
  http.get('*/rest/v1/resources', () => HttpResponse.json(resourcesFixture)),
  http.post('*/auth/v1/otp', () => HttpResponse.json({})),
];
