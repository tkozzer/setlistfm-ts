# Users Endpoints

Provides typed access to the setlist.fm REST API v1.0 user endpoints.

## Available Functions

- `getUser(httpClient, userId)` — `GET /1.0/user/{userId}` _(deprecated upstream: setlist.fm always returns 200 OK even if the user does not exist)_
- `getUserAttended(httpClient, userId, params?)` — `GET /1.0/user/{userId}/attended`
- `getUserEdited(httpClient, userId, params?)` — `GET /1.0/user/{userId}/edited`

## Client Usage

```ts
import { createSetlistFMClient } from "setlistfm-ts";

const client = createSetlistFMClient({
  apiKey: process.env.SETLISTFM_API_KEY!,
  userAgent: "MyApp (contact@example.com)",
});

const attended = await client.getUserAttended("concertfan", 1);
const edited = await client.getUserEdited("concertfan", 1);
```
