/// <reference types="chrome"/>
const allResourceTypes = Object.values(chrome.declarativeNetRequest.ResourceType);

const rules = ( ( url: string, token: string) => {
  return [
    {
      id: 1,
      priority: 1,
      action: {
        type: chrome.declarativeNetRequest.RuleActionType.MODIFY_HEADERS,
        requestHeaders: [
          {
            operation: chrome.declarativeNetRequest.HeaderOperation.SET,
            header: 'x-auth-request-access-token',
            value: token,
          },
        ]
      },
      condition: {
        urlFilter: url,
        resourceTypes: allResourceTypes,
      }
    },
   
  ];
});


export default rules;