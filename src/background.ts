/// <reference types="chrome"/>
import Rules from './rules';
const REFRESH_TOKEN_ALARM_NAME = 'refresh-token-alarm';
let authUrl = 'https://int-sso.beyond-suite.com/realms/staging/protocol/openid-connect';
const redirectUri = 'https://' + chrome.runtime.id + '.chromiumapp.org/provider_cb';

chrome.runtime.onStartup.addListener(
  async () => {
    console.log('Sartup event reveived...');
    const storage: any = await chrome.storage.sync.get(['url','token','clientId','rulesApplied','keycloakUrl']);
    setAuthUrl(storage.keycloakUrl);
    try {
      const {refreshed, error} = await refreshToken(storage.clientId);
      if (error) {
        await chrome.storage.sync.set({
        'error': error
        });
        return;
      }
      if (!refreshed) {
        await login(storage.clientId);
      }
    } catch (error) {
      await chrome.storage.sync.set({
      'error': error
      });
      return;
    }
    if (storage.rulesApplied === 'true') {
      await setRules(storage.url, storage.token);
    }
    const alarm = await chrome.alarms.get(REFRESH_TOKEN_ALARM_NAME);
    if (!alarm){
      await createRefreshTokenAlarm();
    }
    
  }
);

chrome.runtime.onInstalled.addListener(
  async () => {
    console.log('Install event reveived...');
    const storage: any = await chrome.storage.sync.get(['url','token','clientId','rulesApplied','keycloakUrl']);
    setAuthUrl(storage.keycloakUrl);
    try {
      const {refreshed, error} = await refreshToken(storage.clientId);
      if (error) {
        await chrome.storage.sync.set({
        'error': error
        });
        return;
      }
      if (!refreshed) {
        await login(storage.clientId);
      }
    } catch (error) {
      await chrome.storage.sync.set({
      'error': error
      });
      return;
    }
    if (storage.rulesApplied === 'true') {
      await setRules(storage.url, storage.token);
    }
    
    await createRefreshTokenAlarm();
  }
);

chrome.alarms.onAlarm.addListener(async (alarm) => {
  console.log('Refresh token alarm received...');
  const storage: any = await chrome.storage.sync.get([
    'url',
    'token',
    'clientId',
    'rulesApplied',
    'keycloakUrl'
  ]);
  setAuthUrl(storage.keycloakUrl);
  try {
      const {refreshed, error} = await refreshToken(storage.clientId);
      if (error) {
        await chrome.storage.sync.set({
        'error': error
        });
        return;
      }
      if (!refreshed) {
        await login(storage.clientId);
      }
    } catch (error) {
      await chrome.storage.sync.set({
      'error': error
      });
      return;
    }
  if (storage.rulesApplied === 'true') {
    await setRules(storage.url, storage.token);
  }
});

chrome.runtime.onMessage.addListener(
  async (request, sender, sendResponse) => {
    
    if (request.command === 'login') {
      await chrome.storage.sync.set({
        'clientId': request.clientId,
        'url': request.url,
        'keycloakUrl': request.keycloakUrl
      });
      setAuthUrl(request.keycloakUrl);
      const result = await login(request.clientId);
      sendResponse(result);
    } else if (request.command === 'logout') {
      await logout();
    }
  }
);

chrome.runtime.onMessage.addListener(
  async (request) => {
    const storage: any = await chrome.storage.sync.get(['url','token','keycloakUrl']);
    setAuthUrl(storage.keycloakUrl);
    if (request.command === 'apply') {
      await chrome.storage.sync.set({
        'url': request.url,
      });
      await setRules(storage.url, storage.token);
      const _rules = await chrome.declarativeNetRequest.getDynamicRules();
      console.log(_rules);
    } else if (request.command === 'remove') {
      const rules = Rules(storage.url, storage.token);
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: rules.map((rule) => rule.id), // remove existing rules
      });
      await chrome.action.setIcon({path: './assets/images/beyond32.png'});
    }
  }
);

chrome.runtime.onMessage.addListener(
  async (request) => {
    if (request.command === 'start_refresh_token') {
      const storage: any = await chrome.storage.sync.get(['clientId', 'keycloakUrl']);
      setAuthUrl(storage.keycloakUrl);
      try {
      const {refreshed, error} = await refreshToken(storage.clientId);
      if (error) {
        await chrome.storage.sync.set({
        'error': error
        });
        return;
      }
      if (!refreshed) {
        await login(storage.clientId);
      }
    } catch (error) {
      await chrome.storage.sync.set({
      'error': error
      });
      return;
    }
      await createRefreshTokenAlarm();
    } else if (request.command === 'stop_refresh_token') {
      await stopRefreshTokenAlarm();
    }
  }
);

function setAuthUrl(url: string) {
  authUrl = `${url}/protocol/openid-connect`;
}

async function createRefreshTokenAlarm() {
  await chrome.action.setIcon({path: './assets/images/beyond32_active.png'});
  await chrome.alarms.clear(REFRESH_TOKEN_ALARM_NAME);
  const expires_in = (await chrome.storage.sync.get(['expires_in']))['expires_in'];
  const period = Math.floor(expires_in / 60) - 1;
  await chrome.alarms.create(REFRESH_TOKEN_ALARM_NAME, {
    delayInMinutes: 0,
    periodInMinutes: period
  });
  console.log(`Refresh token alarm created for a period of ${period} min`)
}
async function stopRefreshTokenAlarm() {
  await chrome.action.setIcon({path: './assets/images/beyond32.png'});
  await chrome.alarms.clear(REFRESH_TOKEN_ALARM_NAME);
  console.log(`Refresh token alarm stopped`);
}

async function login(clientId: string) {
  console.log('started login on ' + authUrl);
  const options = {
    'interactive': true,
    url: authUrl + '/auth' +
        '?client_id=' + clientId +
        '&action=login' +
        '&redirect_uri=' + encodeURIComponent(redirectUri) +
        '&response_type=code'
  };
  const _redirectUri = await chrome.identity.launchWebAuthFlow(options);
  if (_redirectUri === undefined) {
      console.log(chrome.runtime.lastError);
      throw new Error(chrome.runtime.lastError?.message);
  }
  var matches = _redirectUri.split('?');
  if (matches && matches.length > 1) {
    const result = parseRedirectFragment(matches[1]);
    const tokenResult = await getToken(result.get('code'), clientId)
    await chrome.storage.sync.set({
      'refresh_token': tokenResult.refresh_token,
      'token': tokenResult.access_token,
      'expires_in': tokenResult.expires_in
    });
    console.log('successfull logged...');
    return tokenResult;   
  } else {
    console.log(new Error('Invalid redirect URI'));
    throw new Error('Invalid redirect URI');
  }
  
}

async function logout() {
  await stopRefreshTokenAlarm();
  const options = {
    'interactive': true,
    url: authUrl + '/logout' 
  };
  const storage: any = await chrome.storage.sync.get(['url','token']);
  await removeRules(storage.url, storage.token);
  await chrome.storage.sync.remove('token');
  await chrome.storage.sync.remove('refresh_token');
  await chrome.identity.launchWebAuthFlow(options);
}

type formType = {[key: string]: string};

async function refreshToken(clientId: string) {
  console.log('started refreshing token...');
  const storage = await chrome.storage.sync.get(['clientId','refresh_token']);
  var details: formType = {
    client_id: clientId,
    grant_type: 'refresh_token',
    refresh_token: storage['refresh_token']
  };

  const formBody = Object.keys(details).map(
    key => encodeURIComponent(key) + '=' + encodeURIComponent(details[key])
  ).join('&');

  const response = await fetch(authUrl + '/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
    },
    body: formBody
  })
  try {
    const responseJson = await response.json();
    console.log(responseJson);
    if (responseJson.error) {
      console.error('refresh token error', responseJson.error_description);
      return {refreshed: false, error: responseJson.error_description};
    }
    await chrome.storage.sync.set({
      "refresh_token": responseJson.refresh_token,
      "token": responseJson.access_token
    });
    console.log('Token refreshed...');
    return {refreshed: true, error: null};
  } catch (error) {
    console.error('refresh token error', error);
    throw error;
  }
}

async function getToken(code: string, clientId: string) {
  var details: formType = {
    client_id: clientId,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
    code: code
  };

  const formBody = Object.keys(details).map(
    key => encodeURIComponent(key) + '=' + encodeURIComponent(details[key])
  ).join('&');

  const response = await fetch(authUrl + '/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
    },
    body: formBody
  })
  try {
    const responseJson = await response.json();
    return responseJson;
  } catch (error) {
    console.error('refresh token error', error);
    throw error;
  }
};

async function setRules(url: string, token: string) {
  const rules = Rules(url, token);
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: rules.map((rule) => rule.id), // remove existing rules
    addRules: rules
  });
  await chrome.action.setIcon({path: './assets/images/beyond32_active.png'});
  console.log('Request Rules set...');
}

async function removeRules(url: string, token: string) {
  const rules = Rules(url, token);
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: rules.map((rule) => rule.id), // remove existing rules
  });
  await chrome.action.setIcon({path: './assets/images/beyond32.png'});
  console.log('Request Rules removed...');
}

function parseRedirectFragment(fragment: string) {
  const pairs = fragment.split(/&/);
  let values = new Map();

  pairs.forEach(function(pair) {
    const nameval = pair.split(/=/);
    values.set(nameval[0], nameval[1]);
  });

  return values;
};
