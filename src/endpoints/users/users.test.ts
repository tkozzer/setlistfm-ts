/**
 * @file users.test.ts
 * @description Comprehensive unit tests for setlist.fm Users endpoints.
 * @author tkozzer
 * @module users
 */

import type { Setlists } from "@endpoints/setlists/types";
import type { User } from "@shared/types";
import type { HttpClient } from "@utils/http";

import { AuthenticationError, NotFoundError, ValidationError } from "@shared/error";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { getUser } from "./getUser";
import { getUserAttended } from "./getUserAttended";
import { getUserEdited } from "./getUserEdited";
import {
  GetUserAttendedParamsSchema,
  GetUserEditedParamsSchema,
  UserIdParamSchema,
  UserSchema,
} from "./validation";

describe("users endpoints", () => {
  let mockHttpClient: HttpClient;

  const mockUser: User = {
    userId: "concertfan",
    fullname: "Jane Doe",
    lastFm: "https://www.last.fm/user/concertfan",
    mySpace: "https://myspace.com/concertfan",
    twitter: "https://twitter.com/concertfan",
    flickr: "https://flickr.com/people/concertfan",
    website: "https://example.com",
    about: "Live music enthusiast",
    url: "https://www.setlist.fm/user/concertfan",
  };

  const mockSetlists: Setlists = {
    setlist: [],
    total: 0,
    page: 1,
    itemsPerPage: 20,
  };

  beforeEach(() => {
    mockHttpClient = {
      get: vi.fn(),
    } as unknown as HttpClient;
  });

  describe("index exports", () => {
    it("should export user functions and schemas", async () => {
      const indexModule = await import("./index.js");
      expect(typeof indexModule.getUser).toBe("function");
      expect(typeof indexModule.getUserAttended).toBe("function");
      expect(typeof indexModule.getUserEdited).toBe("function");
      expect(indexModule.UserIdParamSchema).toBeDefined();
      expect(indexModule.UserSchema).toBeDefined();
      expect(indexModule.GetUserAttendedParamsSchema).toBeDefined();
      expect(indexModule.GetUserEditedParamsSchema).toBeDefined();
    });
  });

  describe("validation schemas", () => {
    it("should validate UserIdParamSchema", () => {
      expect(UserIdParamSchema.parse("  concertfan  ")).toBe("concertfan");
      expect(() => UserIdParamSchema.parse("")).toThrow("User ID is required");
      expect(() => UserIdParamSchema.parse("   ")).toThrow("User ID is required");
      expect(() => UserIdParamSchema.parse(123)).toThrow("User ID must be a string");
    });

    it("should validate UserSchema", () => {
      expect(UserSchema.parse(mockUser)).toEqual(mockUser);
      expect(UserSchema.parse({ userId: "minimal" })).toEqual({ userId: "minimal" });
      expect(() => UserSchema.parse(null)).toThrow("User must be an object");
      expect(() => UserSchema.parse({ userId: "" })).toThrow();
      expect(() => UserSchema.parse({ userId: "u1", fullname: 123 })).toThrow();
      expect(() => UserSchema.parse({ userId: "u1", url: "not-a-url" })).toThrow();
    });

    it("should validate pagination schemas", () => {
      expect(GetUserAttendedParamsSchema.parse({ p: 2 })).toEqual({ p: 2 });
      expect(GetUserEditedParamsSchema.parse({})).toEqual({});
      expect(() => GetUserAttendedParamsSchema.parse({ p: 0 })).toThrow();
      expect(() => GetUserEditedParamsSchema.parse({ p: -1 })).toThrow();
    });
  });

  describe("getUser", () => {
    it("should fetch and URL-encode userId", async () => {
      vi.mocked(mockHttpClient.get).mockResolvedValue(mockUser);

      const user = await getUser(mockHttpClient, "  jane doe/1  ");
      expect(user).toEqual(mockUser);
      expect(mockHttpClient.get).toHaveBeenCalledWith("/user/jane%20doe%2F1");
    });

    it("should reject empty userId and propagate errors", async () => {
      await expect(getUser(mockHttpClient, "")).rejects.toThrow(ValidationError);

      vi.mocked(mockHttpClient.get).mockRejectedValueOnce(new AuthenticationError());
      await expect(getUser(mockHttpClient, "concertfan")).rejects.toThrow(AuthenticationError);

      vi.mocked(mockHttpClient.get).mockRejectedValueOnce({
        statusCode: 500,
        message: "Server fail",
      });
      await expect(getUser(mockHttpClient, "concertfan")).rejects.toThrow("Server fail");
    });
  });

  describe("getUserAttended", () => {
    it("should fetch attended setlists with optional pagination", async () => {
      vi.mocked(mockHttpClient.get).mockResolvedValue(mockSetlists);

      const page1 = await getUserAttended(mockHttpClient, "concertfan");
      expect(page1).toEqual(mockSetlists);
      expect(mockHttpClient.get).toHaveBeenCalledWith("/user/concertfan/attended", {});

      await getUserAttended(mockHttpClient, "concertfan", { p: 3 });
      expect(mockHttpClient.get).toHaveBeenCalledWith("/user/concertfan/attended", { p: 3 });
    });

    it("should validate inputs and propagate errors", async () => {
      await expect(getUserAttended(mockHttpClient, "")).rejects.toThrow(ValidationError);
      await expect(getUserAttended(mockHttpClient, "concertfan", { p: 0 })).rejects.toThrow(
        ValidationError,
      );

      vi.mocked(mockHttpClient.get).mockRejectedValueOnce(new NotFoundError("user", "ghost"));
      await expect(getUserAttended(mockHttpClient, "ghost")).rejects.toThrow(NotFoundError);

      vi.mocked(mockHttpClient.get).mockRejectedValueOnce({ statusCode: 502 });
      await expect(getUserAttended(mockHttpClient, "ghost")).rejects.toThrow(
        "Failed to retrieve user attended setlists",
      );
    });
  });

  describe("getUserEdited", () => {
    it("should fetch edited setlists with optional pagination", async () => {
      vi.mocked(mockHttpClient.get).mockResolvedValue(mockSetlists);

      const page1 = await getUserEdited(mockHttpClient, "concertfan");
      expect(page1).toEqual(mockSetlists);
      expect(mockHttpClient.get).toHaveBeenCalledWith("/user/concertfan/edited", {});

      await getUserEdited(mockHttpClient, "concertfan", { p: 2 });
      expect(mockHttpClient.get).toHaveBeenCalledWith("/user/concertfan/edited", { p: 2 });
    });

    it("should validate inputs and propagate errors", async () => {
      await expect(getUserEdited(mockHttpClient, "   ")).rejects.toThrow(ValidationError);
      await expect(getUserEdited(mockHttpClient, "concertfan", { p: -2 })).rejects.toThrow(
        ValidationError,
      );

      vi.mocked(mockHttpClient.get).mockRejectedValueOnce(new NotFoundError("user", "ghost"));
      await expect(getUserEdited(mockHttpClient, "ghost")).rejects.toThrow(NotFoundError);

      vi.mocked(mockHttpClient.get).mockRejectedValueOnce({ statusCode: 500 });
      await expect(getUserEdited(mockHttpClient, "ghost")).rejects.toThrow(
        "Failed to retrieve user edited setlists",
      );
    });
  });
});
