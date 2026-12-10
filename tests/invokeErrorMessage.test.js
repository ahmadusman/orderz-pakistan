import { describe, it, expect } from 'vitest';
import { invokeErrorMessage } from '../src/lib/orderErrorMessage.js';

// When base44.functions.invoke throws (non-2xx), the SDK error's .message is
// the useless "Request failed with status code 400". The server's real reason
// lives on error.response.data ({ error } or { error, errors: [...] }) and must
// reach the customer's toast instead.
describe('invokeErrorMessage', () => {
  it('prefers the server errors[] over the axios status message', () => {
    const err = {
      message: 'Request failed with status code 400',
      response: { data: { error: 'Order could not be placed', errors: ['Chicken Sandwich: Hidden — 86\'d'] } },
    };
    expect(invokeErrorMessage(err)).toBe("Chicken Sandwich: Hidden — 86'd");
  });

  it('falls back to the server error string', () => {
    const err = {
      message: 'Request failed with status code 400',
      response: { data: { error: 'This payment method is not available for this store.' } },
    };
    expect(invokeErrorMessage(err)).toBe('This payment method is not available for this store.');
  });

  it('falls back to error.message when the body carries no reason', () => {
    expect(invokeErrorMessage({ message: 'Network Error' })).toBe('Network Error');
  });

  it('uses the caller fallback when nothing else is available', () => {
    expect(invokeErrorMessage({}, 'Card payment failed. Please try again.'))
      .toBe('Card payment failed. Please try again.');
  });
});