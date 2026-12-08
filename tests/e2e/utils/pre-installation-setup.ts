import axios, { AxiosRequestConfig } from "axios";
import * as jsonfile from "jsonfile";

const file = "data.json";

const savedObj = {};

// Write synchronously so data.json exists before globalSetup returns and the specs read it.
const writeFile = (obj: any) => {
  jsonfile.writeFileSync(file, obj);
};

// get authtoken
export const getAuthToken = async (): Promise<string> => {
  let options = {
    url: `https://${process.env.BASE_API_URL}/v3/user-session`,
    method: "POST",
    headers: {
      "Content-type": "application/json",
    },
    data: {
      user: {
        email: process.env.CONTENTSTACK_LOGIN,
        password: process.env.CONTENTSTACK_PASSWORD,
      },
    },
  };
  let authToken: string | undefined;
  try {
    const result = await axios(options);
    authToken = result?.data?.user?.authtoken;
  } catch (error: any) {
    // Fail loudly: without a token no spec can run. Report only the status and the API's
    // message, never the axios error itself, which carries the request body (the password).
    const status = error?.response?.status ?? "no response";
    const apiError = error?.response?.data?.error_message ?? error?.message;
    throw new Error(`Login to ${process.env.BASE_API_URL} failed (${status}): ${apiError}`);
  }
  if (!authToken) {
    throw new Error(`Login to ${process.env.BASE_API_URL} returned no authtoken`);
  }
  savedObj["authToken"] = authToken;
  writeFile(savedObj);
  return authToken;
};

// Every call below goes through here. A failed call throws a short error with the status and
// the API's own message, never the axios error itself, which carries the authtoken header.
const request = async (what: string, options: AxiosRequestConfig): Promise<any> => {
  try {
    return (await axios(options)).data;
  } catch (error: any) {
    const status = error?.response?.status ?? "no response";
    const data = error?.response?.data;
    const apiError = data?.error_message ?? data?.message ?? error?.message;
    const details = data?.errors ? ` ${JSON.stringify(data.errors)}` : "";
    // The status rides along so a caller can tell a rate limit (429) from a real failure.
    throw Object.assign(new Error(`${what} failed (${status}): ${apiError}${details}`), { status });
  }
};

const cma = (pathname: string) => `https://${process.env.BASE_API_URL}/v3${pathname}`;
const devHub = (pathname: string) => `https://${process.env.DEVELOPER_HUB_API}${pathname}`;

const orgHeaders = (authToken: string) => ({
  "Content-Type": "application/json",
  organization_uid: process.env.CONTENTSTACK_ORGANIZATION_UID,
  authtoken: authToken,
});

const stackHeaders = (authToken: string, stackApiKey: string) => ({
  "Content-Type": "application/json",
  api_key: stackApiKey,
  authtoken: authToken,
});

export interface Stack {
  api_key: string;
  name: string;
  org_uid?: string;
}

// end the API session opened by getAuthToken
export const logout = async (authToken: string): Promise<void> => {
  await request("Logout", { url: cma("/user-session"), method: "DELETE", headers: { authtoken: authToken } });
};

// create a stack in the organization
export const createStack = async (authToken: string, name: string): Promise<Stack> => {
  const result = await request(`Create stack "${name}"`, {
    url: cma("/stacks"),
    method: "POST",
    headers: orgHeaders(authToken),
    data: {
      stack: {
        name,
        description: "Created by the Table app E2E run; deleted by its teardown.",
        master_locale: "en-us",
      },
    },
  });
  return result.stack;
};

export const getStack = async (authToken: string, stackApiKey: string): Promise<Stack> => {
  const result = await request("Read stack", {
    url: cma("/stacks"),
    method: "GET",
    headers: stackHeaders(authToken, stackApiKey),
  });
  return result.stack;
};

// deletes the stack, and with it the content type, the entry and everything else in it
export const deleteStack = async (authToken: string, stackApiKey: string): Promise<void> => {
  await request("Delete stack", {
    url: cma("/stacks"),
    method: "DELETE",
    headers: stackHeaders(authToken, stackApiKey),
  });
};

// create content-type with a Table field
export const createContentType = async (authToken: string, extensionUid: string, stackApiKey: string) => {
  const result = await request("Create content type", {
    url: cma("/content_types"),
    method: "POST",
    headers: stackHeaders(authToken, stackApiKey),
    data: {
      content_type: {
        title: "Table App E2E",
        uid: "table_app_e2e",
        schema: [
          {
            display_name: "Title",
            uid: "title",
            data_type: "text",
            field_metadata: {
              _default: true,
            },
            unique: false,
            mandatory: true,
            multiple: false,
          },
          {
            display_name: "URL",
            uid: "url",
            data_type: "text",
            field_metadata: {
              _default: true,
            },
            unique: false,
            multiple: false,
          },
          {
            display_name: "Table App",
            uid: "table_app",
            data_type: "json",
            extension_uid: extensionUid,
            config: {},
            mandatory: true,
            field_metadata: {
              extension: true,
            },
            multiple: false,
            unique: false,
          },
        ],
      },
    },
  });
  return result.content_type;
};

// create entry
export const createEntry = async (
  authToken: string,
  contentTypeId: string,
  stackApiKey: string,
  title = "Test Entry",
) => {
  const result = await request("Create entry", {
    url: cma(`/content_types/${contentTypeId}/entries`),
    params: { locale: "en-us" },
    method: "POST",
    headers: stackHeaders(authToken, stackApiKey),
    data: {
      entry: {
        title,
        url: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      },
    },
  });
  return result.entry;
};

// The custom field that the installed app added to the stack. The stack is new, so the app's
// field is the only Marketplace field in it; it is still matched by name when that is possible.
export const getExtensionFieldUid = async (
  authToken: string,
  stackApiKey: string,
  locationName?: string,
): Promise<string | undefined> => {
  const result = await request("List field extensions", {
    url: cma("/extensions"),
    method: "GET",
    params: {
      query: JSON.stringify({ type: "field" }),
      include_marketplace_extensions: true,
    },
    headers: stackHeaders(authToken, stackApiKey),
  });
  const list = (result?.extensions ?? []) as Array<{ uid?: string; title?: string }>;
  const match = list.find((e) => e?.title === locationName) ?? (list.length === 1 ? list[0] : undefined);
  if (!match && list.length > 1) {
    const titles = list.map((e) => e?.title).join(", ");
    throw new Error(`No field extension named "${locationName ?? "(any)"}" in the stack; found: ${titles}`);
  }
  return match?.uid;
};

export const getInstalledApp = async (authToken: string, appId: string) => {
  return request("List app installations", {
    url: devHub(`/apps/${appId}/installations`),
    method: "GET",
    headers: orgHeaders(authToken),
  });
};

// uninstall app from the stack
export const uninstallApp = async (authToken: string, installId: string) => {
  return request("Uninstall app", {
    url: devHub(`/installations/${installId}`),
    method: "DELETE",
    headers: orgHeaders(authToken),
  });
};

// deletes the created test app during tear down
export const deleteApp = async (authToken: string, appId: string) => {
  await request("Delete app", {
    url: devHub(`/apps/${appId}`),
    method: "DELETE",
    headers: orgHeaders(authToken),
  });
};

// create app in developer hub
export const createApp = async (authToken: string, name: string): Promise<string> => {
  const result = await request(`Create app "${name}"`, {
    url: devHub("/apps"),
    method: "POST",
    headers: orgHeaders(authToken),
    data: {
      name,
      target_type: "stack",
    },
  });
  return result.data.uid;
};

// updating app in developer hub: add the custom field location & set baseUrl
export const updateApp = async (authToken: string, appId: string, locationName: string) => {
  return request("Set the app's UI location", {
    url: devHub(`/apps/${appId}`),
    method: "PUT",
    headers: orgHeaders(authToken),
    data: {
      // Developer Hub takes ui_location.base_url from hosting.deployment_url, which defaults to
      // http://localhost:3000 for a new app; set both or the field iframe loads localhost.
      hosting: {
        provider: "external",
        deployment_url: `${process.env.APP_BASE_URL}`,
      },
      ui_location: {
        locations: [
          {
            type: "cs.cm.stack.custom_field",
            meta: [
              {
                name: locationName,
                path: "/field-extension",
                signed: false,
                enabled: true,
                data_type: "json",
              },
            ],
          },
        ],
        signed: true,
        base_url: `${process.env.APP_BASE_URL}`,
      },
    },
  });
};

// install app in stack & return installation id
export const installApp = async (authToken: string, appId: string, stackApiKey: string): Promise<string> => {
  const result = await request("Install app", {
    url: devHub(`/apps/${appId}/install`),
    method: "POST",
    headers: orgHeaders(authToken),
    data: {
      target_type: "stack",
      target_uid: stackApiKey,
    },
  });
  return result.data.installation_uid;
};
