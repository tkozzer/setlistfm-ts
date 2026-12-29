/**
 * @file error.test.ts
 * @description Tests for unified error hierarchy and error mapping utilities.
 * @author tkozzer
 * @module shared/error
 */

import { describe, expect, it } from "vite-plus/test";

import {
  AuthenticationError,
  createErrorFromResponse,
  handleEndpointError,
  NotFoundError,
  RateLimitError,
  ServerError,
  SetlistFMAPIError,
  SetlistFMError,
  TimeoutError,
  ValidationError,
} from "../error";

describe("Error Utilities", () => {
  describe("SetlistFMError & SetlistFMAPIError", () => {
    it("should create base SetlistFMError with message only", () => {
      const error = new SetlistFMError("Base error");

      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(SetlistFMError);
      expect(error.name).toBe("SetlistFMError");
      expect(error.message).toBe("Base error");
      expect(error.statusCode).toBeUndefined();
      expect(error.response).toBeUndefined();
      expect(error.endpoint).toBeUndefined();
    });

    it("should make SetlistFMAPIError extend SetlistFMError", () => {
      const response = { code: 500, message: "Server error" };
      const error = new SetlistFMAPIError("Test error", 500, "/test", response);

      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(SetlistFMError);
      expect(error).toBeInstanceOf(SetlistFMAPIError);
      expect(error.message).toBe("Test error");
      expect(error.name).toBe("SetlistFMAPIError");
      expect(error.statusCode).toBe(500);
      expect(error.endpoint).toBe("/test");
      expect(error.response).toEqual(response);
    });
  });

  describe("Typed error subclasses", () => {
    it("should preserve 401 and 403 status codes on AuthenticationError", () => {
      const defaultErr = new AuthenticationError();
      expect(defaultErr).toBeInstanceOf(SetlistFMError);
      expect(defaultErr).toBeInstanceOf(SetlistFMAPIError);
      expect(defaultErr.statusCode).toBe(401);
      expect(defaultErr.message).toBe("Invalid or missing API key");

      const forbidden = new AuthenticationError("Forbidden", 403, "/artist/123");
      expect(forbidden.statusCode).toBe(403);
      expect(forbidden.endpoint).toBe("/artist/123");
    });

    it("should create NotFoundError with resource, identifier, and endpoint", () => {
      const error = new NotFoundError("artist", "abc123", "/artist/abc123");

      expect(error).toBeInstanceOf(SetlistFMError);
      expect(error).toBeInstanceOf(SetlistFMAPIError);
      expect(error.message).toBe("artist with identifier 'abc123' not found");
      expect(error.name).toBe("NotFoundError");
      expect(error.statusCode).toBe(404);
      expect(error.endpoint).toBe("/artist/abc123");
    });

    it("should create RateLimitError with optional retryAfter", () => {
      const defaultErr = new RateLimitError();
      expect(defaultErr.statusCode).toBe(429);
      expect(defaultErr.retryAfter).toBeUndefined();

      const withRetry = new RateLimitError(
        "Slow down",
        "/search/artists",
        { message: "Slow down" },
        1500,
      );
      expect(withRetry.statusCode).toBe(429);
      expect(withRetry.retryAfter).toBe(1500);
      expect(withRetry.endpoint).toBe("/search/artists");
    });

    it("should create ValidationError with optional field", () => {
      const error = new ValidationError("Invalid field", "mbid");
      expect(error).toBeInstanceOf(SetlistFMError);
      expect(error.statusCode).toBe(400);
      expect(error.field).toBe("mbid");
      expect(error.name).toBe("ValidationError");
    });

    it("should preserve 5xx status codes on ServerError", () => {
      const defaultErr = new ServerError();
      expect(defaultErr.statusCode).toBe(500);

      const gateway = new ServerError("Bad gateway", 502, "/search/setlists");
      expect(gateway.statusCode).toBe(502);
      expect(gateway.endpoint).toBe("/search/setlists");
    });

    it("should create TimeoutError extending SetlistFMAPIError", () => {
      const err = new TimeoutError();
      expect(err).toBeInstanceOf(SetlistFMError);
      expect(err).toBeInstanceOf(SetlistFMAPIError);
      expect(err).toBeInstanceOf(TimeoutError);
      expect(err.name).toBe("TimeoutError");
      expect(err.message).toBe("Request timed out");
      expect(err.statusCode).toBeUndefined();
    });
  });

  describe("createErrorFromResponse", () => {
    it("should map 400, 401, 403, 404, 429, 5xx, and unknown statuses accurately", () => {
      const badReq = createErrorFromResponse(400, "Bad request", "/search/artists", {
        error: "bad",
      });
      expect(badReq).toBeInstanceOf(ValidationError);
      expect(badReq.endpoint).toBe("/search/artists");
      expect(badReq.response).toEqual({ error: "bad" });

      const unauth = createErrorFromResponse(401, "Unauthorized", "/artist/123");
      expect(unauth).toBeInstanceOf(AuthenticationError);
      expect(unauth.statusCode).toBe(401);

      const forbidden = createErrorFromResponse(403, "Forbidden", "/artist/123");
      expect(forbidden).toBeInstanceOf(AuthenticationError);
      expect(forbidden.statusCode).toBe(403);

      const notFound = createErrorFromResponse(404, "Not found", "/artist/abc123?p=1");
      expect(notFound).toBeInstanceOf(NotFoundError);
      expect(notFound.message).toBe("artist with identifier 'abc123' not found");

      const subResourceNotFound = createErrorFromResponse(
        404,
        "Not found",
        "/user/jane%20doe/attended?p=2",
      );
      expect(subResourceNotFound).toBeInstanceOf(NotFoundError);
      expect(subResourceNotFound.message).toBe("user with identifier 'jane doe' not found");

      const malformedEncoded = createErrorFromResponse(404, "Not found", "/user/%E0%A4%A/edited");
      expect(malformedEncoded).toBeInstanceOf(NotFoundError);
      expect(malformedEncoded.message).toBe("user with identifier '%E0%A4%A' not found");

      const singleSegNotFound = createErrorFromResponse(404, "Not found", "/unknown");
      expect(singleSegNotFound.message).toBe("Resource with identifier 'unknown' not found");

      const emptyEndpointNotFound = createErrorFromResponse(404, "Not found");
      expect(emptyEndpointNotFound.message).toBe("Resource with identifier 'unknown' not found");

      const emptySlashNotFound = createErrorFromResponse(404, "Not found", "/");
      expect(emptySlashNotFound.message).toBe("Resource with identifier 'unknown' not found");

      const rateLimit = createErrorFromResponse(
        429,
        "Too many requests",
        "/search/setlists",
        undefined,
        2000,
      );
      expect(rateLimit).toBeInstanceOf(RateLimitError);
      expect((rateLimit as RateLimitError).retryAfter).toBe(2000);

      for (const code of [500, 502, 503, 504, 522]) {
        const srv = createErrorFromResponse(code, `Server ${code}`, "/test");
        expect(srv).toBeInstanceOf(ServerError);
        expect(srv.statusCode).toBe(code);
      }

      const teapot = createErrorFromResponse(418, "Teapot", "/tea", { data: "tea" });
      expect(teapot).toBeInstanceOf(SetlistFMAPIError);
      expect(teapot).not.toBeInstanceOf(ServerError);
      expect(teapot.statusCode).toBe(418);
      expect(teapot.endpoint).toBe("/tea");
      expect(teapot.response).toEqual({ data: "tea" });
    });
  });

  describe("handleEndpointError", () => {
    it("should rethrow SetlistFMError and standard Error instances", () => {
      const apiErr = new NotFoundError("artist", "123");
      expect(() => handleEndpointError(apiErr, "/artist/123", "Fallback")).toThrow(apiErr);

      const genericErr = new Error("Boom");
      expect(() => handleEndpointError(genericErr, "/artist/123", "Fallback")).toThrow(genericErr);
    });

    it("should map plain error-like objects and primitives via createErrorFromResponse", () => {
      expect(() =>
        handleEndpointError({ statusCode: 404, message: "Missing" }, "/artist/123", "Fallback"),
      ).toThrow(NotFoundError);

      expect(() => handleEndpointError({ statusCode: 503 }, "/artist/123", "Fallback")).toThrow(
        "Fallback",
      );

      expect(() => handleEndpointError("unexpected", "/artist/123", "Fallback")).toThrow(
        ServerError,
      );
    });
  });
});
