import axios from "axios";
import * as jsonfile from "jsonfile";

type ExtensionUid = string;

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

// create content-type
export const createContentType = async (
  authToken: string,
  extension_uid: ExtensionUid,
  stackApiKey: string | undefined,
) => {
  const generateUid = `Test Content Type_${Math.floor(Math.random() * 10000)}`;
  let options = {
    url: `https://${process.env.BASE_API_URL}/v3/content_types`,
    method: "POST",
    headers: {
      api_key: stackApiKey,
      authtoken: authToken,
      "Content-type": "application/json",
    },
    data: {
      content_type: {
        title: generateUid,
        uid: generateUid.replace(/\s/g, "_").toLowerCase(),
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
            extension_uid: extension_uid,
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
  };
  try {
    return (await axios(options)).data;
  } catch (error) {
    return error;
  }
};

// create entry
export const createEntry = async (authToken: string, contentTypeId: string, stackApiKey: string | undefined) => {
  let generateTitle = `Test Entry ${Math.floor(Math.random() * 1000)}`;
  let options = {
    url: `https://${process.env.BASE_API_URL}/v3/content_types/${contentTypeId}/entries`,
    params: { locale: "en-us" },
    method: "POST",
    headers: {
      api_key: stackApiKey,
      authtoken: authToken,
      "Content-type": "application/json",
    },
    data: {
      entry: {
        title: generateTitle,
        url: "test-entry",
      },
    },
  };
  try {
    return (await axios(options)).data.entry;
  } catch (error) {
    return error;
  }
};

// get list of apps/extension IDs
export const getExtensionFieldUid = async (
  authToken: string,
  stackApiKey: string | undefined,
  opts?: { nameContains?: string },
): Promise<string> => {
  const options = {
    url: `https://${process.env.BASE_API_URL}/v3/extensions`,
    method: "GET" as const,
    params: {
      query: {
        type: "field",
      },
      include_marketplace_extensions: true,
    },
    headers: {
      api_key: stackApiKey,
      authtoken: authToken,
    },
  };
  try {
    const result = await axios(options);
    const list = (result.data?.extensions ?? []) as Array<any>;
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error("No field extensions found in stack");
    }
    const nameNeedle = (opts?.nameContains || process.env.TABLE_APP_NAME || "Table").toLowerCase();
    // Try to find extension that matches the Table app
    const match =
      list.find((e) => (e?.title || "").toLowerCase().includes(nameNeedle)) ||
      list.find((e) => (e?.name || "").toLowerCase().includes(nameNeedle)) ||
      list[0];
    const uid = match?.uid || match;
    if (!uid || typeof uid !== "string") {
      throw new Error("Unable to resolve extension uid");
    }
    return uid;
  } catch (error: any) {
    throw new Error(`Failed to get extension uid: ${error?.message || JSON.stringify(error)}`);
  }
};

export const getInstalledApp = async (authToken: string, appId: string) => {
  let options = {
    url: `https://${process.env.DEVELOPER_HUB_API}/apps/${appId}/installations`,
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      organization_uid: process.env.CONTENTSTACK_ORGANIZATION_UID,
      authtoken: authToken,
    },
  };
  try {
    return (await axios(options)).data;
  } catch (error) {
    return error;
  }
};

// uninstall app from the stack
export const uninstallApp = async (authToken: string, installId: string) => {
  let options = {
    url: `https://${process.env.DEVELOPER_HUB_API}/installations/${installId}`,
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      organization_uid: process.env.CONTENTSTACK_ORGANIZATION_UID,
      authtoken: authToken,
    },
  };
  try {
    return (await axios(options)).data;
  } catch (error) {
    return error;
  }
};

// deletes the created test app during tear down
export const deleteApp = async (token, appId) => {
  let options = {
    url: `https://${process.env.DEVELOPER_HUB_API}/apps/${appId}`,
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      organization_uid: process.env.CONTENTSTACK_ORGANIZATION_UID,
      authtoken: token,
    },
  };
  try {
    await axios(options);
  } catch (error) {
    return error;
  }
};

// deletes the created content type during tear down
export const deleteContentType = async (token, contentTypeId) => {
  let options = {
    url: `https://${process.env.BASE_API_URL}/v3/content_types/${contentTypeId}`,
    method: "DELETE",
    headers: {
      api_key: process.env.STACK_API_KEY,
      authtoken: token,
      "Content-type": "application/json",
    },
  };
  try {
    await axios(options);
  } catch (error) {
    return error;
  }
};

// create app in developer hub
export const createApp = async (authToken: string) => {
  let options = {
    url: `https://${process.env.DEVELOPER_HUB_API}/apps`,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      organization_uid: process.env.CONTENTSTACK_ORGANIZATION_UID,
      authtoken: authToken,
    },
    data: {
      name: `Table App ${Math.floor(Math.random() * 1000)}`,
      target_type: "stack",
    },
  };
  try {
    return (await axios(options)).data.data.uid;
  } catch (error) {
    return error;
  }
};

// updating app in developer hub & set baseUrl
export const updateApp = async (authToken: string, appId: string) => {
  let options = {
    url: `https://${process.env.DEVELOPER_HUB_API}/apps/${appId}`,
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      organization_uid: process.env.CONTENTSTACK_ORGANIZATION_UID,
      authtoken: authToken,
    },
    data: {
      ui_location: {
        locations: [
          {
            type: "cs.cm.stack.custom_field",
            meta: [
              {
                name: `Table App ${Math.floor(Math.random() * 1000)}`,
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
  };
  try {
    return (await axios(options)).data;
  } catch (error) {
    return error;
  }
};

// install app in stack & return installation id
export const installApp = async (authToken: string, appId: string, stackApiKey: string | undefined) => {
  let options = {
    url: `https://${process.env.DEVELOPER_HUB_API}/apps/${appId}/install`,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      organization_uid: process.env.CONTENTSTACK_ORGANIZATION_UID,
      authtoken: authToken,
    },
    data: {
      target_type: "stack",
      target_uid: stackApiKey,
    },
  };
  try {
    const result = await axios(options);
    return result.data.data.installation_uid;
  } catch (error) {
    return error;
  }
};
