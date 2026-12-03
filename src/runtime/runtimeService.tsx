/**
 * @license
 * Copyright 2023 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { Notification } from '@jupyterlab/apputils';
import {
  API_HEADER_CONTENT_TYPE,
  API_HEADER_BEARER,
  HTTP_METHOD,
  USER_INFO_URL,
  gcpServiceUrls,
  STATUS_RUNNING,
  DATAPROC_SERVICE_NAME,
  LightningEngineDisplayNameMap,
  DATAPROC_LIGHTNING_ENGINE_PROPERTY
} from '../utils/const';
import {
  authApi,
  loggedFetch,
  authenticatedFetch,
  jobTimeFormat,
  handleApiError
} from '../utils/utils';
import { DataprocLoggingService, LOG_LEVEL } from '../utils/loggingService';
import {
  ISessionTemplate,
  ISessionTemplateDisplay,
  ISessionTemplateRoot
} from '../utils/listRuntimeTemplateInterface';
import { JupyterLab } from '@jupyterlab/application';
import { requestAPI } from '../handler/handler';

interface IUserInfoResponse {
  email: string;
  picture: string;
  error: {
    message: string;
    code: number;
  };
}
interface IApiResponse {
  name?: string;
  error?: {
    message: string;
    code: number;
  };
}
interface INetworkAPI {
  network: string;
  error: {
    message: string;
    code: number;
  };
}

interface Network {
  selfLink: string;
  network: string;
  subnetworks: string;
}
interface Region {
  name: string;
}

type IKeyRings = {
  keyRings?: Array<{
    name: string;
  }>;
  error?: {
    message: string;
    code: number;
  };
};

interface IKey {
  primary?: {
    state: string;
  };
  name: string;
}
interface IKeyListResponse {
  cryptoKeys?: IKey[];
  error?: {
    message: string;
    code: number;
  };
}

interface DataprocApiStatusResponse {
  success: boolean;
  is_enabled: boolean;
  error?: string;
}

interface MetastoreServiceResponse {
    transformedServiceList: string[];
    isError: boolean;
    message?: string; // Optional message for errors
}

export class RuntimeService {
  static deleteRuntimeTemplateAPI = async (
    selectedRuntimeTemplate: string,
    selectedRuntimeTemplateDisplayName: string
  ) => {
    const credentials = await authApi();
    const { DATAPROC } = await gcpServiceUrls;
    if (credentials) {
      loggedFetch(`${DATAPROC}/${selectedRuntimeTemplate}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': API_HEADER_CONTENT_TYPE,
          Authorization: API_HEADER_BEARER + credentials.access_token
        }
      })
        .then(async (response: Response) => {
          const formattedResponse = await response.json();
          if (formattedResponse?.error?.code) {
            Notification.emit(formattedResponse?.error?.message, 'error', {
              autoClose: 5000
            });
          } else {
            Notification.emit(
              `${selectedRuntimeTemplateDisplayName} is deleted successfully`,
              'success',
              {
                autoClose: 5000
              }
            );
            console.log(response);
          }
        })
        .catch((err: Error) => {
          DataprocLoggingService.log('Error deleting session', LOG_LEVEL.ERROR);

          Notification.emit(
            `Failed to delete the session ${selectedRuntimeTemplateDisplayName} : ${err}`,
            'error',
            {
              autoClose: 5000
            }
          );
        });
    }
  };
  static listRuntimeTemplatesAPIService = async (
    renderActions: (value: ISessionTemplate) => React.JSX.Element,
    setIsLoading: (value: boolean) => void,
    setRuntimeTemplateslist: (value: ISessionTemplateDisplay[]) => void,
    setRunTimeTemplateAllList: (value: ISessionTemplate[]) => void,
    setApiDialogOpen: (value: boolean) => void,
    setPollingDisable: (value: boolean) => void,
    setEnableLink: (value: string) => void,
    nextPageToken?: string,
    previousRuntimeTemplatesList?: object,
    previousRuntimeTemplatesAllList?: object
  ) => {
    try {
      const pageToken = nextPageToken ?? '';
      const queryParams = new URLSearchParams({
        pageSize: '50',
        pageToken: pageToken
      });

      const response = await authenticatedFetch({
        uri: 'sessionTemplates',
        method: HTTP_METHOD.GET,
        regionIdentifier: 'locations',
        queryParams: queryParams
      });
      const credentials = await authApi();
      const formattedResponse: ISessionTemplateRoot = await response.json();
      let transformRuntimeTemplatesListData: ISessionTemplateDisplay[] = [];
      if (formattedResponse && formattedResponse.sessionTemplates) {
        const jupyterSessionTemplates = formattedResponse.sessionTemplates.filter(
        (template: ISessionTemplate) => template.jupyterSession
      );
        jupyterSessionTemplates.sort(
          (a: { updateTime: string }, b: { updateTime: string }) => {
            const dateA = new Date(a.updateTime);
            const dateB = new Date(b.updateTime);
            return Number(dateB) - Number(dateA);
          }
        );
        transformRuntimeTemplatesListData = jupyterSessionTemplates.map(
          (data: ISessionTemplate) => {
            const startTimeDisplay = data.updateTime
              ? jobTimeFormat(data.updateTime)
              : '';

            let displayName = '';

            if (data.jupyterSession && data.jupyterSession.displayName) {
              displayName = data.jupyterSession.displayName;
            }
            let authentication = '';

            const authType =
              data.environmentConfig?.executionConfig?.authenticationConfig
                ?.userWorkloadAuthenticationType;

            if (authType === 'END_USER_CREDENTIALS') {
              authentication = 'User Account';
            } else {
              authentication = 'Service Account';
            }
            // Extracting runtimeId from name
            // Example: "projects/{projectName}/locations/{region}/sessionTemplates/{runtimeid}",

            const engine = data.runtimeConfig?.properties?.[DATAPROC_LIGHTNING_ENGINE_PROPERTY] ?? 'default';

            return {
              name: displayName,
              owner: data.creator,
              description: data.description,
              engine: LightningEngineDisplayNameMap.get(engine),
              authentication: authentication,
              lastModified: startTimeDisplay,
              actions: renderActions(data),
              id: data.name.split('/')[5]
            };
          }
        );
        const existingRuntimeTemplatesAllData =
          previousRuntimeTemplatesAllList ?? [];
        //setStateAction never type issue
        let allRuntimeTemplatesAllData: ISessionTemplate[] = [
          ...(existingRuntimeTemplatesAllData as []),
          ...jupyterSessionTemplates
        ];

        const existingRuntimeTemplatesData = previousRuntimeTemplatesList ?? [];
        //setStateAction never type issue
        let allRuntimeTemplatesData: ISessionTemplateDisplay[] = [
          ...(existingRuntimeTemplatesData as []),
          ...transformRuntimeTemplatesListData
        ];

        if (formattedResponse.nextPageToken) {
          this.listRuntimeTemplatesAPIService(
            renderActions,
            setIsLoading,
            setRuntimeTemplateslist,
            setRunTimeTemplateAllList,
            setApiDialogOpen,
            setPollingDisable,
            setEnableLink,
            formattedResponse.nextPageToken,
            allRuntimeTemplatesData,
            allRuntimeTemplatesAllData
          );
        } else {
          setRunTimeTemplateAllList(allRuntimeTemplatesAllData);
          setRuntimeTemplateslist(allRuntimeTemplatesData);
          setIsLoading(false);
        }
      } else {
        setRunTimeTemplateAllList([]);
        setRuntimeTemplateslist([]);
        setIsLoading(false);
      }
      if (formattedResponse?.error?.code) {
        handleApiError(
          formattedResponse,
          credentials,
          setApiDialogOpen,
          setEnableLink,
          setPollingDisable,
          'runtimeTemplates'
        );
      }
    } catch (error) {
      setIsLoading(false);
      DataprocLoggingService.log(
        'Error listing runtime templates',
        LOG_LEVEL.ERROR
      );

      Notification.emit(
        `Failed to fetch runtime templates : ${error}`,
        'error',
        {
          autoClose: 5000
        }
      );
    }
  };
  static displayUserInfoService = async (
    setUserInfo: (value: string) => void
  ) => {
    const credentials = await authApi();
    if (credentials) {
      loggedFetch(USER_INFO_URL, {
        method: 'GET',
        headers: {
          'Content-Type': API_HEADER_CONTENT_TYPE,
          Authorization: API_HEADER_BEARER + credentials.access_token
        }
      })
        .then((response: Response) => {
          response
            .json()
            .then((responseResult: IUserInfoResponse) => {
              setUserInfo(responseResult.email);
              if (responseResult?.error?.code) {
                Notification.emit(responseResult?.error?.message, 'error', {
                  autoClose: 5000
                });
              }
            })
            .catch((e: Error) => console.error(e));
        })
        .catch((err: Error) => {
          DataprocLoggingService.log(
            'Error displaying user info',
            LOG_LEVEL.ERROR
          );
          Notification.emit(
            `Failed to fetch user information : ${err}`,
            'error',
            {
              autoClose: 5000
            }
          );
        });
    }
  };
  static listSharedVPCService = async (
    projectName: string | undefined,
    setSharedSubNetworkList: (value: string[]) => void
  ) => {
    if (!projectName) {
      setSharedSubNetworkList([]);
      return;
    }
    try {
      const credentials = await authApi();
      const { REGION_URL } = await gcpServiceUrls;
      if (!credentials) {
        setSharedSubNetworkList([]);
        return false;
      }
      const apiURL = `${REGION_URL}/${projectName}/aggregated/subnetworks/listUsable`;
      const response = await loggedFetch(apiURL, {
        method: 'GET',
        headers: {
          'Content-Type': API_HEADER_CONTENT_TYPE,
          Authorization: API_HEADER_BEARER + credentials.access_token
        }
      });
      const responseResult: {
        items?: Array<{ subnetwork?: string }>;
        error?: { message: string; code: number };
      } = await response.json();
      /*
              Extracting subNetwork from items
              Example: "https://www.googleapis.com/compute/v1/projects/{projectName}/aggregated/subnetworks/listUsable",
            */

      if (responseResult?.error?.code) {
        setSharedSubNetworkList([]);
        Notification.emit(responseResult.error.message, 'error', {
          autoClose: 5000
        });
        return;
      }

      const transformedSharedvpcSubNetworkList: string[] = (
        responseResult?.items ?? []
      )
        .map((data: { subnetwork?: string }) => {
          if (!data?.subnetwork) {
            return undefined;
          }
          // Extract region and subnet from the subnet URI.
          const matches =
            /\/compute\/v1\/projects\/(?<project>[^/]+)\/regions\/(?<region>[^/]+)\/subnetworks\/(?<subnetwork>[^/?#]+)/.exec(
              data.subnetwork
            )?.groups;
          if (matches?.['region'] !== credentials.region_id) {
            // If region doesn't match the current region, set it to undefined and let
            // it be filtered out below.
            return undefined;
          }
          return matches?.['subnetwork'];
        })
        // Filter out empty values
        .filter((subNetwork): subNetwork is string => Boolean(subNetwork));

      setSharedSubNetworkList(transformedSharedvpcSubNetworkList);
    } catch (err) {
      setSharedSubNetworkList([]);
      console.error('Error displaying sharedVPC subNetwork', err);
      DataprocLoggingService.log(
        'Error displaying sharedVPC subNetwork',
        LOG_LEVEL.ERROR
      );
      Notification.emit(
        `Failed to fetch sharedVPC subNetwork : ${err}`,
        'error',
        {
          autoClose: 5000
        }
      );
    }
  };
  static runtimeSharedProjectService = async (
    setProjectInfo: (value: string) => void,
    setSharedSubNetworkList: (value: string[]) => void
  ) => {
    const credentials = await authApi();
    const { REGION_URL } = await gcpServiceUrls;
    if (credentials) {
      const apiURL = `${REGION_URL}/${credentials.project_id}/getXpnHost`;
      try {
        const response: Response = await loggedFetch(apiURL, {
          method: 'GET',
          headers: {
            'Content-Type': API_HEADER_CONTENT_TYPE,
            Authorization: API_HEADER_BEARER + credentials.access_token
          }
        });
        const responseText =
          typeof response.text === 'function'
            ? await response.text()
            : JSON.stringify(await response.json());
        if (!responseText || !responseText.trim()) {
          setSharedSubNetworkList([]);
          return;
        }
        const responseResult: IApiResponse = JSON.parse(responseText);
        if (responseResult?.error?.code) {
          setSharedSubNetworkList([]);
          Notification.emit(responseResult.error.message, 'error', {
            autoClose: 5000
          });
          return;
        }
        if (!responseResult?.name) {
          setSharedSubNetworkList([]);
          return;
        }
        setProjectInfo(responseResult.name);
        await this.listSharedVPCService(
          responseResult.name,
          setSharedSubNetworkList
        );
      } catch (err) {
        setSharedSubNetworkList([]);
        DataprocLoggingService.log(
          'Error fetching Shared VPC host project',
          LOG_LEVEL.ERROR
        );

        Notification.emit(
          `Failed to fetch Shared VPC host project : ${err}`,
          'error',
          {
            autoClose: 5000
          }
        );
      }
    }
  };
  static listNetworksFromSubNetworkAPIService = async (
    subnetwork: string,
    setIsloadingNetwork: (value: boolean) => void,
    setNetworkSelected: (value: string) => void,
    setSubNetworkSelected: (value: string) => void,
    setIsLoadingSubNetwork: (value: boolean) => void
  ) => {
    setSubNetworkSelected('');
    setIsloadingNetwork(true);
    const credentials = await authApi();
    const { COMPUTE } = await gcpServiceUrls;
    if (credentials) {
      loggedFetch(
        `${COMPUTE}/projects/${credentials.project_id}/regions/${credentials.region_id}/subnetworks/${subnetwork}`,
        {
          headers: {
            'Content-Type': API_HEADER_CONTENT_TYPE,
            Authorization: API_HEADER_BEARER + credentials.access_token
          }
        }
      )
        .then((response: Response) => {
          response
            .json()
            .then((responseResult: INetworkAPI) => {
              let transformedNetworkSelected = '';
              /*
         Extracting network from items
         Example: "https://www.googleapis.com/compute/v1/projects/{projectName}/global/subnetworks/",
      */
              transformedNetworkSelected = responseResult.network.split('/')[9];

              setNetworkSelected(transformedNetworkSelected);
              setSubNetworkSelected(subnetwork);
              if (responseResult?.error?.code) {
                Notification.emit(responseResult?.error?.message, 'error', {
                  autoClose: 5000
                });
              }
            })

            .catch((e: Error) => {
              console.error(e);
            });
        })
        .catch((err: Error) => {
          DataprocLoggingService.log(
            'Error selecting Network',
            LOG_LEVEL.ERROR
          );
          Notification.emit(`Error selecting Network : ${err}`, 'error', {
            autoClose: 5000
          });
        })
        .finally(() => {
          setIsloadingNetwork(false);
          setIsLoadingSubNetwork(true);
        });
    }
  };
  static listClustersAPIService = async (
    setClustersList: (value: string[]) => void
  ) => {
    try {
      const queryParams = new URLSearchParams({ pageSize: '100' });
      const response = await authenticatedFetch({
        uri: 'clusters',
        method: HTTP_METHOD.GET,
        regionIdentifier: 'regions',
        queryParams: queryParams
      });
      const formattedResponse = await response.json();
      let transformClusterListData: string[] = [];
      if (formattedResponse.clusters) {
        transformClusterListData = formattedResponse.clusters
          .filter(
            (data: { clusterName: string; status: { state: string } }) => {
              return data.status.state === STATUS_RUNNING;
            }
          )
          .map((data: { clusterName: string }) => data.clusterName);
        setClustersList(transformClusterListData);
      } else {
        setClustersList([]);
      }
    } catch (error) {
      DataprocLoggingService.log('Error listing clusters', LOG_LEVEL.ERROR);

      Notification.emit(`Failed to list the clusters : ${error}`, 'error', {
        autoClose: 5000
      });
    }
  };

  static checkDataprocApiEnabledService = async () => {
    try {
      const data: DataprocApiStatusResponse = await requestAPI(
        `checkApiEnabled?service_name=${DATAPROC_SERVICE_NAME}`,
        {
          method: 'POST'
        }
      );
      return data;
    } catch (reason) {
      return reason;
    }
  };
  static listNetworksAPIService = async (
    setNetworklist: (value: string[]) => void,
    setNetworkSelected: (value: string) => void,
    selectedRuntimeClone: any,
    setIsloadingNetwork: (value: boolean) => void,
    setIsloadingSubNetwork: (value: boolean) => void
  ) => {
    setIsloadingNetwork(true);
    let hasNetworks = false;
    const { COMPUTE } = await gcpServiceUrls;
    try {
      const response = await authenticatedFetch({
        baseUrl: COMPUTE,
        uri: 'networks',
        method: HTTP_METHOD.GET,
        regionIdentifier: 'global'
      });
      const formattedResponse: {
        items?: Network[];
        error?: { message: string; code: number };
      } = await response.json();
      /*
        Extracting network from items
        Example: "https://www.googleapis.com/compute/v1/projects/{projectName}/global/networks/",
      */

      if (formattedResponse?.error?.code) {
        setNetworklist([]);
        Notification.emit(formattedResponse.error.message, 'error', {
          autoClose: 5000
        });
        return;
      }
      if (formattedResponse?.items && formattedResponse.items.length > 0) {
        const transformedNetworkList = formattedResponse.items
          .map((data: Network) => {
            return data?.selfLink?.split('/')[9] ?? '';
          })
          .filter(Boolean);

        setNetworklist(transformedNetworkList);
        if (selectedRuntimeClone === undefined) {
          if (transformedNetworkList.length > 0) {
            hasNetworks = true;
            setNetworkSelected(transformedNetworkList[0]);
          } else {
            DataprocLoggingService.log(
              'No networks found. Account may lack access to list networks',
              LOG_LEVEL.ERROR
            );

            Notification.emit(
              'No networks found. Account may lack access to list networks.',
              'error',
              {
                autoClose: 5000
              }
            );
          }
        }
      } else {
        setNetworklist([]);
        DataprocLoggingService.log(
          'No networks found. Account may lack access to list networks',
          LOG_LEVEL.ERROR
        );
        Notification.emit(
          'No networks found. Account may lack access to list networks.',
          'error',
          {
            autoClose: 5000
          }
        );
      }
    } catch (error) {
      setNetworklist([]);
      DataprocLoggingService.log('Error listing Networks', LOG_LEVEL.ERROR);
      Notification.emit(`Error listing Networks : ${error}`, 'error', {
        autoClose: 5000
      });
    } finally {
      setIsloadingNetwork(false);
      setIsloadingSubNetwork(hasNetworks);
    }
  };

  static logListMetastoreServicesError(result : MetastoreServiceResponse, code: string, message: string) {
    const errMsg = `Error listing Metastore services (${code}): ${message}`;
    DataprocLoggingService.log(errMsg, LOG_LEVEL.ERROR);
    result.isError = true;
    result.message = errMsg;
    return result;
  }

  static listMetaStoreAPIService = async (
    projectId: string,
    location: string,
    network: string | undefined,
  ): Promise<MetastoreServiceResponse> => {
    const credentials = await authApi();
    const { METASTORE } = await gcpServiceUrls;
    let filteredServicesArray: any = [];
    let transformedServiceList: string[] = [];

    let result = {
      transformedServiceList: filteredServicesArray, 
            isError: false, 
            message: ''
    }

    if (!credentials) {
      result.isError = true;
      result.message = 'Unable to retrieve credentials.';
      return result;
    }

    try {
      const response = await loggedFetch(
        `${METASTORE}/projects/${projectId}/locations/${location}/services`,
        {
          headers: {
            'Content-Type': API_HEADER_CONTENT_TYPE,
            Authorization: API_HEADER_BEARER + credentials.access_token
          }
        }
      );

      const responseResult: {
        services: {
          name: string;
          network: string;
          hiveMetastoreConfig: {
            endpointProtocol: string;
          };
        }[];
        error: {
          message: string;
          code: number;
        };
      } = await response.json();

      if (responseResult?.error?.code) {
        this.logListMetastoreServicesError(result,
          String(responseResult.error.code),
          responseResult.error.message
        );
      }

      // Filter based on endpointProtocol and network
      const filteredServices = responseResult?.services?.filter(service => {
        return (
          service.hiveMetastoreConfig.endpointProtocol === 'GRPC' ||
          (service.hiveMetastoreConfig.endpointProtocol === 'THRIFT' &&
            location == credentials.region_id &&
            service.network.match(/\/networks\/(?<networkName>[^/]+)$/)?.groups?.networkName === network)
        );
      });

      if (filteredServices) {
        filteredServicesArray.push(...filteredServices);
      }

      transformedServiceList = (filteredServicesArray as any[]).map(
        (data: any) => (typeof data === 'string' ? data : data?.name ?? String(data))
      );

      result.transformedServiceList = transformedServiceList;
      return result;
    } catch (err: any) {
      return this.logListMetastoreServicesError(result , err?.code ?? 'unknown', err?.message ?? String(err));
    }
  };
  
  static regionListAPIService = async (
    projectId: string,
    network: string | undefined
  ): Promise<string[]> => {
    const credentials = await authApi();
    const { REGION_URL } = await gcpServiceUrls;
    let transformedServiceList: string[] = [];
    let result: MetastoreServiceResponse = {
      transformedServiceList: [],
      isError: false,
      message: ''
    };

    if(!credentials) {
      return transformedServiceList;
    }
    try {
      const response = await loggedFetch(`${REGION_URL}/${projectId}/regions`, {
        headers: {
          'Content-Type': API_HEADER_CONTENT_TYPE,
          Authorization: API_HEADER_BEARER + credentials.access_token
        }
      });

      const responseResult: {
        items: Region[];
        error: {
          code: number;
          message: string;
        };
      } = await response.json();
      
      let transformedRegionList = responseResult.items?.map(
        (data: Region) => data.name
      );

      const servicePromises = transformedRegionList?.map(location =>
        this.listMetaStoreAPIService(projectId, location, network)
      ) ?? result;

      const results = await Promise.all(servicePromises);

      results.forEach(response => {
        transformedServiceList.push(...response.transformedServiceList);
      });

      return transformedServiceList;
    } catch (err: any) {
      const errMsg = `Error listing Metastore services (${err?.code}): ${err?.message}`;
      DataprocLoggingService.log(errMsg, LOG_LEVEL.ERROR);
      return transformedServiceList;
    }
  };

  static listSubNetworksAPIService = async (
    network: string,
    setSubNetworklist: (value: string[]) => void,
    setSubNetworkSelected: (value: string) => void,
    selectedRuntimeClone: any,
    setIsloadingSubNetwork: (value: boolean) => void
  ) => {
    setIsloadingSubNetwork(true);
    const credentials = await authApi();
    const { COMPUTE } = await gcpServiceUrls;
    if (credentials) {
      loggedFetch(
        `${COMPUTE}/projects/${credentials.project_id}/regions/${credentials.region_id}/subnetworks`,
        {
          headers: {
            'Content-Type': API_HEADER_CONTENT_TYPE,
            Authorization: API_HEADER_BEARER + credentials.access_token
          }
        }
      )
        .then((response: Response) => {
          response
            .json()
            .then(
              (responseResult: {
                items: {
                  name: string;
                  network: string;
                  privateIpGoogleAccess: boolean;
                }[];
                error: {
                  message: string;
                  code: number;
                };
              }) => {
                const filteredServices = responseResult?.items?.filter(
                  (item: { network: string; privateIpGoogleAccess: boolean }) =>
                    item.network.split('/')[9] === network &&
                    item.privateIpGoogleAccess === true
                );
                if (filteredServices) {
                  const transformedServiceList = filteredServices.map(
                    (data: { name: string }) => data.name
                  );
                  setSubNetworklist(transformedServiceList);
                  if (transformedServiceList.length > 0) {
                    setSubNetworkSelected(transformedServiceList[0]);
                  } else {
                    const errorMessage = `There are no subnetworks with Google Private Access enabled for network "${network}"`;
                    Notification.emit(errorMessage, 'error', {
                      autoClose: 5000
                    });
                    DataprocLoggingService.log(errorMessage, LOG_LEVEL.ERROR);
                  }
                } else {
                  const errorMessage = `No subNetworks found for network ${network}`;
                  Notification.emit(errorMessage, 'error', {
                    autoClose: 5000
                  });
                  DataprocLoggingService.log(errorMessage, LOG_LEVEL.ERROR);
                }
                setIsloadingSubNetwork(false);
                if (responseResult?.error?.code) {
                  Notification.emit(responseResult?.error?.message, 'error', {
                    autoClose: 5000
                  });
                }
              }
            )
            .catch((e: Error) => {
              console.error(e);
            });
        })
        .catch((err: Error) => {
          DataprocLoggingService.log(
            'Error listing subNetworks',
            LOG_LEVEL.ERROR
          );
          setIsloadingSubNetwork(false);

          Notification.emit(`Error listing subNetworks : ${err}`, 'error', {
            autoClose: 5000
          });
        });
    }
  };
  static updateRuntimeApiService = async (
    payload: any,
    app: JupyterLab,
    fromPage: string,
    runTimeSelected: string,
    displayNameSelected: string,
    setError: any,
    setOpenCreateTemplate: (value: boolean) => void
  ) => {
    const credentials = await authApi();
    const { DATAPROC } = await gcpServiceUrls;
    if (credentials) {
      loggedFetch(
        `${DATAPROC}/projects/${credentials.project_id}/locations/${credentials.region_id}/sessionTemplates/${runTimeSelected}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
          headers: {
            'Content-Type': API_HEADER_CONTENT_TYPE,
            Authorization: API_HEADER_BEARER + credentials.access_token
          }
        }
      )
        .then(async (response: Response) => {
          if (response.ok) {
            const responseResult = await response.json();
            setOpenCreateTemplate(false);

            Notification.emit(
              `Runtime Template ${displayNameSelected} successfully updated`,
              'success',
              {
                autoClose: 5000
              }
            );
            if (fromPage === 'launcher') {
              app.shell.activeWidget?.close();
            }
            console.log(responseResult);
          } else {
            const errorResponse = await response.json();
            console.log(errorResponse);
            setError({ isOpen: true, message: errorResponse.error.message });
            Notification.emit(errorResponse?.error?.message, 'error', {
              autoClose: 5000
            });
          }
        })
        .catch((err: Error) => {
          DataprocLoggingService.log(
            'Error updating template',
            LOG_LEVEL.ERROR
          );

          Notification.emit(`Failed to update the template : ${err}`, 'error', {
            autoClose: 5000
          });
        });
    }
  };

  static listKeyRingsAPIService = async (
    setKeyRinglist: (value: string[]) => void
  ) => {
    const credentials = await authApi();
    const { CLOUD_KMS } = await gcpServiceUrls;
    if (credentials) {
      loggedFetch(
        `${CLOUD_KMS}/projects/${credentials.project_id}/locations/${credentials.region_id}/keyRings`,
        {
          headers: {
            'Content-Type': API_HEADER_CONTENT_TYPE,
            Authorization: API_HEADER_BEARER + credentials.access_token
          }
        }
      )
        .then((response: Response) => {
          response
            .json()
            .then((responseResult: IKeyRings) => {
              if (responseResult?.error?.code) {
                setKeyRinglist([]);
                Notification.emit(responseResult.error.message, 'error', {
                  autoClose: 5000
                });
                return;
              }

              const transformedKeyList = (responseResult?.keyRings ?? [])
                .map((data: { name?: string }) => data?.name?.split('/')[5] ?? '')
                .filter(Boolean);
              setKeyRinglist(transformedKeyList);
            })
            .catch((e: Error) => {
              console.error(e);
              setKeyRinglist([]);
            });
        })
        .catch((err: Error) => {
          setKeyRinglist([]);
          DataprocLoggingService.log('Error listing KeyRings', LOG_LEVEL.ERROR);
          Notification.emit(`Error listing KeyRings : ${err}`, 'error', {
            autoClose: 5000
          });
        });
    }
  };

  static listKeysAPIService = async (
    keyRing: string,
    setKeylist: (value: string[]) => void,
    setKeySelected: (value: string) => void
  ) => {
    const credentials = await authApi();
    const { CLOUD_KMS } = await gcpServiceUrls;
    if (credentials) {
      loggedFetch(
        `${CLOUD_KMS}/projects/${credentials.project_id}/locations/${credentials.region_id}/keyRings/${keyRing}/cryptoKeys`,
        {
          headers: {
            'Content-Type': API_HEADER_CONTENT_TYPE,
            Authorization: API_HEADER_BEARER + credentials.access_token
          }
        }
      )
        .then((response: Response) => {
          response
            .json()
            .then((responseResult: IKeyListResponse) => {
              if (responseResult?.error?.code) {
                setKeylist([]);
                setKeySelected('');
                Notification.emit(responseResult.error.message, 'error', {
                  autoClose: 5000
                });
                return;
              }

              const transformedKeyList = (responseResult?.cryptoKeys ?? [])
                .filter(
                  (data: IKey) =>
                    data?.primary && data.primary.state === 'ENABLED'
                )
                .map((data: { name?: string }) => data?.name?.split('/')[7] ?? '')
                .filter(Boolean);
              setKeylist(transformedKeyList);
              setKeySelected(transformedKeyList[0] ?? '');
            })
            .catch((e: Error) => {
              console.error(e);
              setKeylist([]);
              setKeySelected('');
            });
        })
        .catch((err: Error) => {
          setKeylist([]);
          setKeySelected('');
          DataprocLoggingService.log('Error listing Keys', LOG_LEVEL.ERROR);
          Notification.emit(`Error listing Keys : ${err}`, 'error', {
            autoClose: 5000
          });
        });
    }
  };
}
