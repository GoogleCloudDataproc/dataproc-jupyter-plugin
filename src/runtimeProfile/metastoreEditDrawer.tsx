/**
 * @license
 * Copyright 2026 Google LLC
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

import React, { useEffect, useRef, useState } from 'react';
import {
  Checkbox,
  CircularProgress,
  FormControl,
  FormControlLabel,
  InputAdornment,
  InputLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Select,
  TextField
} from '@mui/material';
import { Notification } from '@jupyterlab/apputils';
import { EditDrawer } from '../controls/EditDrawer';
import { ProjectSelectorModal } from '../controls/ProjectSelectorModal';
import { ExternalLinkIcon } from './runtimeProfileEditDrawers';
import {
  CatalogSelectionMode,
  IMetastoreConfig,
  MetastoreType
} from './runtimeProfileInterface';
import {
  getDefaultLakehouseCatalogName,
  LAKEHOUSE_RUNTIME_CATALOG,
  METASTORE_NONE
} from './runtimeProfileMapper';
import {
  listHiveCatalogsAPI,
  listIcebergCatalogsAPI
} from '../utils/biglakeService';
import { metastoreServiceListAPI } from '../utils/metastoreService';
import ApiEnableDialog from '../utils/apiErrorPopup';
import {
  METASTORE_API_NOT_ENABLED_MESSAGE,
  METASTORE_API_PATH
} from '../utils/const';
import { getConsoleUrl } from '../utils/consoleUrl';
import { authApi } from '../utils/utils';

export const DATAPROC_METASTORE = 'Dataproc Metastore';
// Delay before a typed project ID is used to fetch catalogs or services.
export const PROJECT_INPUT_DEBOUNCE_MS = 500;
// Catalog names become part of property keys, so dots and spaces are not allowed.
const CATALOG_NAME_REGEX = /^[A-Za-z0-9_-]+$/;
export const CATALOG_NAME_INVALID_ERROR =
  'Use only letters, numbers, hyphens (-) and underscores (_).';

interface IMetastoreTypeCardProps {
  title: string;
  description: string;
  selected: boolean;
  onSelect: () => void;
}

/** Selectable card, styled like the tier cards. */
const MetastoreTypeCard: React.FC<IMetastoreTypeCardProps> = ({
  title,
  description,
  selected,
  onSelect
}) => (
  <div
    className={`node-config-card ${selected ? 'selected' : ''}`}
    onClick={onSelect}
    role="button"
    tabIndex={0}
    aria-pressed={selected}
    onKeyDown={e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelect();
      }
    }}
  >
    <div className="node-config-card-title">{title}</div>
    <div className="node-config-card-desc">{description}</div>
  </div>
);

interface IProjectIdFieldProps {
  id: string;
  label: string;
  value: string;
  className?: string;
  onChange: (projectId: string) => void;
  onBrowse: () => void;
}

/**
 * Project ID input with a Browse button inside the field. Typed values reach
 * onChange after a short pause or on blur, so callers don't fetch on every
 * keystroke.
 */
const ProjectIdField: React.FC<IProjectIdFieldProps> = ({
  id,
  label,
  value,
  className,
  onChange,
  onBrowse
}) => {
  const [draft, setDraft] = useState<string>(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Pick up values set outside the input (signed-in project).
  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (draft.trim() === value) {
      return;
    }
    const timer = setTimeout(
      () => onChangeRef.current(draft.trim()),
      PROJECT_INPUT_DEBOUNCE_MS
    );
    return () => clearTimeout(timer);
  }, [draft, value]);

  return (
    <TextField
      id={id}
      className={className}
      label={label}
      value={draft}
      onChange={e => setDraft(e.target.value)}
      onBlur={() => {
        if (draft.trim() !== value) {
          onChange(draft.trim());
        }
      }}
      variant="outlined"
      size="small"
      fullWidth
      InputLabelProps={{ shrink: true }}
      InputProps={{
        endAdornment: (
          <InputAdornment position="end">
            <button
              type="button"
              className="edit-drawer-browse-btn"
              onClick={onBrowse}
            >
              Browse
            </button>
          </InputAdornment>
        )
      }}
    />
  );
};

interface IAsyncOptionsSelectProps {
  id: string;
  label: string;
  value: string;
  options: string[];
  isLoading: boolean;
  loadingText: string;
  emptyText: string;
  onChange: (value: string) => void;
  /** Options listed before the fetched ones */
  fixedOptions?: string[];
}

/** Select whose options are fetched, with loading and empty states. */
const AsyncOptionsSelect: React.FC<IAsyncOptionsSelectProps> = ({
  id,
  label,
  value,
  options,
  isLoading,
  loadingText,
  emptyText,
  onChange,
  fixedOptions = []
}) => {
  const formControlRef = useRef<HTMLDivElement>(null);
  const [menuWidth, setMenuWidth] = useState<number | undefined>(undefined);
  const renderedOptions = isLoading || options.length === 0 ? [] : options;
  const hasMatchingOption =
    value === '' ||
    fixedOptions.includes(value) ||
    renderedOptions.includes(value);

  return (
    <FormControl ref={formControlRef} size="small" fullWidth variant="outlined">
      <InputLabel id={`${id}-label`} shrink>
        {label}
      </InputLabel>
      <Select
        labelId={`${id}-label`}
        id={id}
        label={label}
        notched
        displayEmpty
        value={value}
        onOpen={() => {
          const width = formControlRef.current?.clientWidth;
          if (width) {
            setMenuWidth(width);
          }
        }}
        onChange={e => onChange(e.target.value as string)}
        disabled={isLoading}
        MenuProps={{
          PaperProps: {
            className: 'metastore-drawer-menu-paper',
            style: menuWidth ? { width: menuWidth } : undefined
          }
        }}
        renderValue={selected => {
          if (isLoading) {
            return (
              <span className="metastore-drawer-select-loading">
                <CircularProgress
                  size={16}
                  aria-hidden="true"
                  className="metastore-drawer-option-spinner"
                />
                {loadingText}
              </span>
            );
          }
          if (selected) {
            return selected;
          }
          return options.length === 0 ? emptyText : '';
        }}
      >
        {fixedOptions.map(option => (
          <MenuItem key={option} value={option} title={option}>
            {option}
          </MenuItem>
        ))}
        {!hasMatchingOption && (
          <MenuItem value={value} disabled>
            {value}
          </MenuItem>
        )}
        {isLoading ? (
          <MenuItem value="" disabled>
            <CircularProgress
              size={16}
              aria-hidden="true"
              className="metastore-drawer-option-spinner"
            />
            {loadingText}
          </MenuItem>
        ) : options.length === 0 ? (
          <MenuItem value="" disabled>
            {emptyText}
          </MenuItem>
        ) : (
          options.map(option => (
            <MenuItem key={option} value={option} title={option}>
              {option}
            </MenuItem>
          ))
        )}
      </Select>
    </FormControl>
  );
};

interface IMetastoreDrawerState {
  metastoreType: MetastoreType;
  projectId: string;
  icebergRestEndpointEnabled: boolean;
  catalogSelectionMode: CatalogSelectionMode;
  catalogId: string;
  catalogName: string;
  dataprocMetastoreService: string;
  hiveEndpointEnabled: boolean;
  hiveProjectId: string;
  hiveCatalogId: string;
  hiveCatalogName: string;
}

/** Drawer field values for a saved config; unset fields get their defaults. */
const deriveDrawerState = (
  config: IMetastoreConfig,
  region: string,
  defaultProjectId: string = ''
): IMetastoreDrawerState => ({
  metastoreType: config.metastoreType ?? 'lakehouse',
  projectId: config.projectId || defaultProjectId,
  icebergRestEndpointEnabled: config.icebergRestEndpointEnabled ?? true,
  catalogSelectionMode: config.catalogSelectionMode ?? 'new',
  catalogId: config.catalogId ?? '',
  catalogName: config.catalogName ?? getDefaultLakehouseCatalogName(region),
  dataprocMetastoreService: config.dataprocMetastoreService || METASTORE_NONE,
  hiveEndpointEnabled: Boolean(config.hiveEndpointEnabled),
  hiveProjectId: config.hiveProjectId || config.projectId || defaultProjectId,
  hiveCatalogId: config.hiveCatalogId ?? '',
  hiveCatalogName: config.hiveCatalogName ?? ''
});

const isInvalidCatalogName = (name: string): boolean =>
  name.trim() !== '' && !CATALOG_NAME_REGEX.test(name.trim());

const METASTORE_SERVICE_NAME = 'metastore.googleapis.com';

const isMetastoreApiDisabledError = (error: unknown): boolean => {
  const errorResponse = (
    error as {
      errorResponse?: {
        error?: {
          code?: number;
          message?: string;
          details?: Array<{
            reason?: string;
            metadata?: { service?: string };
          }>;
        };
      };
    }
  )?.errorResponse;

  const errorCode = errorResponse?.error?.code;
  if (errorCode !== undefined && errorCode !== 403) {
    return false;
  }

  const details = errorResponse?.error?.details;
  if (Array.isArray(details)) {
    const serviceDisabledDetails = details.filter(
      detail => detail?.reason === 'SERVICE_DISABLED'
    );
    if (serviceDisabledDetails.length > 0) {
      return serviceDisabledDetails.some(
        detail =>
          !detail?.metadata?.service ||
          detail.metadata.service === METASTORE_SERVICE_NAME
      );
    }
  }

  const errorMessage = (
    errorResponse?.error?.message ||
    (error instanceof Error ? error.message : String(error))
  ).toLowerCase();

  return (
    errorMessage.includes('has not been used in project') ||
    ((errorMessage.includes(METASTORE_SERVICE_NAME) ||
      errorMessage.includes('metastore api')) &&
      (errorMessage.includes('is disabled') ||
        errorMessage.includes('not enabled')))
  );
};

export interface IMetastoreEditDrawerProps {
  open: boolean;
  config: IMetastoreConfig;
  /** Region of the runtime profile. */
  region?: string;
  /** Project ID of the runtime profile; falls back to signed-in project when omitted. */
  projectId?: string;
  onClose: () => void;
  onSave: (updatedConfig: IMetastoreConfig) => void;
}

export const MetastoreEditDrawer: React.FC<IMetastoreEditDrawerProps> = ({
  open,
  config,
  region = '',
  projectId: profileProjectId = '',
  onClose,
  onSave
}) => {
  const [state, setState] = useState<IMetastoreDrawerState>(() =>
    deriveDrawerState(config, region, profileProjectId)
  );
  const [activeProjectId, setActiveProjectId] =
    useState<string>(profileProjectId);
  const [projectModalTarget, setProjectModalTarget] = useState<
    'project' | 'hive' | null
  >(null);
  const [catalogsList, setCatalogsList] = useState<string[]>([]);
  const [isLoadingCatalogs, setIsLoadingCatalogs] = useState<boolean>(false);
  const [hiveCatalogsList, setHiveCatalogsList] = useState<string[]>([]);
  const [isLoadingHiveCatalogs, setIsLoadingHiveCatalogs] =
    useState<boolean>(false);
  const [dpmsServicesList, setDpmsServicesList] = useState<string[]>([]);
  const [isLoadingDpmsServices, setIsLoadingDpmsServices] =
    useState<boolean>(false);
  const [apiDialogOpen, setApiDialogOpen] = useState<boolean>(false);
  const [enableLink, setEnableLink] = useState<string>('');

  const update = (changes: Partial<IMetastoreDrawerState>) =>
    setState(prev => ({ ...prev, ...changes }));

  // Another project has other catalogs and services, so drop what was picked
  // for the previous one; the list effects below pick again for the new one.
  const changeProjectId = (projectId: string) =>
    setState(prev =>
      prev.projectId === projectId
        ? prev
        : {
            ...prev,
            projectId,
            catalogId: '',
            dataprocMetastoreService: METASTORE_NONE
          }
    );

  const changeHiveProjectId = (hiveProjectId: string) =>
    setState(prev =>
      prev.hiveProjectId === hiveProjectId
        ? prev
        : {
            ...prev,
            hiveProjectId,
            hiveCatalogId: '',
            // A name that only mirrored the old catalog ID follows the new one.
            hiveCatalogName:
              prev.hiveCatalogName === prev.hiveCatalogId
                ? ''
                : prev.hiveCatalogName
          }
    );

  // Reset the fields from the saved config each time the drawer opens, and
  // default empty project fields to the profile's project or signed-in project.
  useEffect(() => {
    setApiDialogOpen(false);
    if (!open) {
      return;
    }
    setActiveProjectId(profileProjectId);
    setState(deriveDrawerState(config, region, profileProjectId));
    if (profileProjectId) {
      return;
    }
    let cancelled = false;
    authApi()
      .then(credentials => {
        const signedInProject = credentials?.project_id;
        if (cancelled || !signedInProject) {
          return;
        }
        setActiveProjectId(signedInProject);
        setState(prev => ({
          ...prev,
          projectId: prev.projectId || signedInProject,
          hiveProjectId: prev.hiveProjectId || signedInProject
        }));
      })
      .catch(err => {
        console.error('Failed to get active project ID', err);
      });
    return () => {
      cancelled = true;
    };
  }, [open, config, region, profileProjectId]);

  // Catalogs for "Choose existing catalog in project".
  useEffect(() => {
    if (
      !open ||
      state.metastoreType !== 'lakehouse' ||
      !state.icebergRestEndpointEnabled ||
      state.catalogSelectionMode !== 'existing' ||
      !state.projectId
    ) {
      return;
    }
    let cancelled = false;
    setIsLoadingCatalogs(true);
    listIcebergCatalogsAPI(state.projectId)
      .then(catalogs => {
        if (cancelled) {
          return;
        }
        setCatalogsList(catalogs);
        // Pre-select the first catalog when none is chosen yet.
        setState(prev => ({
          ...prev,
          catalogId: prev.catalogId || catalogs[0] || ''
        }));
      })
      .catch(() => {
        if (!cancelled) {
          setCatalogsList([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingCatalogs(false);
        }
      });
    return () => {
      cancelled = true;
      setIsLoadingCatalogs(false);
    };
  }, [
    open,
    state.metastoreType,
    state.icebergRestEndpointEnabled,
    state.catalogSelectionMode,
    state.projectId
  ]);

  // Catalogs for the Hive endpoint.
  useEffect(() => {
    if (
      !open ||
      state.metastoreType !== 'lakehouse' ||
      !state.hiveEndpointEnabled ||
      !state.hiveProjectId
    ) {
      return;
    }
    let cancelled = false;
    setIsLoadingHiveCatalogs(true);
    listHiveCatalogsAPI(state.hiveProjectId)
      .then(catalogs => {
        if (cancelled) {
          return;
        }
        setHiveCatalogsList(catalogs);
        // Pre-select the first catalog when none is chosen yet.
        setState(prev =>
          prev.hiveCatalogId || !catalogs[0]
            ? prev
            : {
                ...prev,
                hiveCatalogId: catalogs[0],
                hiveCatalogName: prev.hiveCatalogName || catalogs[0]
              }
        );
      })
      .catch(() => {
        if (!cancelled) {
          setHiveCatalogsList([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingHiveCatalogs(false);
        }
      });
    return () => {
      cancelled = true;
      setIsLoadingHiveCatalogs(false);
    };
  }, [
    open,
    state.metastoreType,
    state.hiveEndpointEnabled,
    state.hiveProjectId
  ]);

  // Dataproc Metastore services.
  useEffect(() => {
    if (!open || state.metastoreType !== 'dataproc' || !state.projectId) {
      return;
    }
    let cancelled = false;
    setIsLoadingDpmsServices(true);
    metastoreServiceListAPI(state.projectId, '')
      .then(services => {
        if (!cancelled) {
          setDpmsServicesList(services);
        }
      })
      .catch(error => {
        if (!cancelled) {
          setDpmsServicesList([]);
          if (isMetastoreApiDisabledError(error)) {
            setEnableLink(
              getConsoleUrl(
                `${METASTORE_API_PATH}?project=${encodeURIComponent(
                  state.projectId.trim()
                )}`,
                { globalOnly: true }
              ) ?? ''
            );
            setApiDialogOpen(true);
            return;
          }
          Notification.emit(
            `Failed to fetch Dataproc Metastore services: ${error}`,
            'error',
            { autoClose: 5000 }
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingDpmsServices(false);
        }
      });
    return () => {
      cancelled = true;
      setIsLoadingDpmsServices(false);
    };
  }, [open, state.metastoreType, state.projectId]);

  const catalogNameError = isInvalidCatalogName(state.catalogName);
  const hiveCatalogNameError = isInvalidCatalogName(state.hiveCatalogName);

  const isSaveDisabled = (() => {
    // "None" is a valid selection: a Dataproc Metastore without a service, or
    // a Lakehouse runtime catalog with no endpoint enabled.
    if (state.metastoreType === 'dataproc') {
      return false;
    }
    // Both endpoints wait while their catalogs load, so a quick Save after a
    // project change can't go out before that project's catalog is picked.
    if (state.icebergRestEndpointEnabled) {
      if (
        state.catalogSelectionMode === 'existing' &&
        (isLoadingCatalogs || !state.catalogId)
      ) {
        return true;
      }
      // An empty new catalog name meaning is the region's default name.
      if (state.catalogSelectionMode === 'new' && catalogNameError) {
        return true;
      }
    }
    if (
      state.hiveEndpointEnabled &&
      (isLoadingHiveCatalogs ||
        !state.hiveProjectId.trim() ||
        !state.hiveCatalogId ||
        !state.hiveCatalogName.trim() ||
        hiveCatalogNameError)
    ) {
      return true;
    }
    return false;
  })();

  // Save only the fields of the selected metastore and enabled endpoints.
  // Hidden fields keep their values while the drawer is open, but are dropped.
  const handleSave = () => {
    const projectId = state.projectId.trim();
    // Unset means the runtime profile's own project.
    const otherProjectId =
      projectId && projectId !== activeProjectId ? projectId : undefined;

    if (state.metastoreType === 'dataproc') {
      onSave({
        metastore: DATAPROC_METASTORE,
        metastoreType: 'dataproc',
        projectId: otherProjectId,
        dataprocMetastoreService:
          state.dataprocMetastoreService !== METASTORE_NONE
            ? state.dataprocMetastoreService
            : undefined
      });
      return;
    }

    const isIcebergEnabled = state.icebergRestEndpointEnabled;
    const isNewCatalog = state.catalogSelectionMode === 'new';
    const catalogName = state.catalogName.trim();
    const isHiveEnabled = state.hiveEndpointEnabled;
    onSave({
      // With no endpoint enabled, no Lakehouse catalog is configured.
      metastore:
        isIcebergEnabled || isHiveEnabled
          ? LAKEHOUSE_RUNTIME_CATALOG
          : METASTORE_NONE,
      metastoreType: 'lakehouse',
      projectId: isIcebergEnabled ? otherProjectId : undefined,
      icebergRestEndpointEnabled: isIcebergEnabled,
      catalogSelectionMode: isIcebergEnabled
        ? state.catalogSelectionMode
        : undefined,
      catalogId:
        isIcebergEnabled && !isNewCatalog
          ? state.catalogId || undefined
          : undefined,
      // The region's default name isn't saved, so it follows region changes.
      catalogName:
        isIcebergEnabled &&
        isNewCatalog &&
        catalogName &&
        catalogName !== getDefaultLakehouseCatalogName(region)
          ? catalogName
          : undefined,
      hiveEndpointEnabled: isHiveEnabled,
      hiveProjectId: isHiveEnabled
        ? state.hiveProjectId.trim() || undefined
        : undefined,
      hiveCatalogId: isHiveEnabled
        ? state.hiveCatalogId || undefined
        : undefined,
      hiveCatalogName: isHiveEnabled
        ? state.hiveCatalogName.trim() || undefined
        : undefined
    });
  };

  return (
    <>
      <EditDrawer
        open={open}
        title="Metastore configuration"
        width="560px"
        subtitle="Choose the metastore that manages your dataset. By default, a runtime profile will use the Lakehouse runtime catalog in the same project as the runtime profile, but you can choose a Lakehouse runtime catalog in a different project or a Dataproc Metastore instance."
        onClose={onClose}
        onSave={handleSave}
        isSaveDisabled={isSaveDisabled}
      >
        <div className="edit-drawer-field-group">
          <div className="runtime-profile-section-title">
            Select metastore and project
          </div>
          <div className="node-config-cards-container metastore-drawer-cards">
            <MetastoreTypeCard
              title={LAKEHOUSE_RUNTIME_CATALOG}
              description="Modern, serverless metastore for your Lakehouse"
              selected={state.metastoreType === 'lakehouse'}
              onSelect={() => update({ metastoreType: 'lakehouse' })}
            />
            <MetastoreTypeCard
              title={DATAPROC_METASTORE}
              description="Legacy-managed Hive Metastore (HMS)"
              selected={state.metastoreType === 'dataproc'}
              onSelect={() => update({ metastoreType: 'dataproc' })}
            />
          </div>
        </div>

        {state.metastoreType === 'lakehouse' && (
          <>
            <div className="edit-drawer-field-group">
              <FormControlLabel
                control={
                  <Checkbox
                    checked={state.icebergRestEndpointEnabled}
                    onChange={e =>
                      update({ icebergRestEndpointEnabled: e.target.checked })
                    }
                    size="small"
                  />
                }
                label="Iceberg REST Endpoint"
              />

              {state.icebergRestEndpointEnabled && (
                <>
                  <div className="edit-drawer-helper-text">
                    Specify the Iceberg REST Catalog endpoints.
                  </div>

                  <ProjectIdField
                    id="metastore-project-id"
                    className="metastore-drawer-row"
                    label="Project ID"
                    value={state.projectId}
                    onChange={changeProjectId}
                    onBrowse={() => setProjectModalTarget('project')}
                  />

                  <div className="edit-drawer-field-group metastore-drawer-subsection">
                    <div className="runtime-profile-section-title">
                      Choose your default catalog
                    </div>
                    <div className="edit-drawer-helper-text">
                      Managed Service for Apache Spark will automatically create
                      a default catalog for you unless you designate an existing
                      one from your metastore.
                    </div>

                    <RadioGroup
                      value={state.catalogSelectionMode}
                      onChange={e =>
                        update({
                          catalogSelectionMode: e.target
                            .value as CatalogSelectionMode
                        })
                      }
                    >
                      <FormControlLabel
                        value="existing"
                        control={<Radio size="small" />}
                        label="Choose existing catalog in project"
                      />

                      {state.catalogSelectionMode === 'existing' && (
                        <div className="metastore-drawer-indented">
                          <AsyncOptionsSelect
                            id="existing-catalog-select"
                            label="Catalog ID"
                            value={state.catalogId}
                            options={catalogsList}
                            isLoading={isLoadingCatalogs}
                            loadingText="Loading catalogs..."
                            emptyText="No catalogs found in project"
                            onChange={catalogId => update({ catalogId })}
                          />
                        </div>
                      )}

                      <FormControlLabel
                        value="new"
                        control={<Radio size="small" />}
                        label="Define new default catalog"
                      />

                      {state.catalogSelectionMode === 'new' && (
                        <div className="metastore-drawer-indented">
                          <TextField
                            id="new-catalog-name"
                            label="Default catalog name"
                            value={state.catalogName}
                            onChange={e =>
                              update({ catalogName: e.target.value })
                            }
                            placeholder={
                              getDefaultLakehouseCatalogName(region) ||
                              'standard-lh-catalog-<region>'
                            }
                            error={catalogNameError}
                            helperText={
                              catalogNameError
                                ? CATALOG_NAME_INVALID_ERROR
                                : undefined
                            }
                            variant="outlined"
                            size="small"
                            fullWidth
                            InputLabelProps={{ shrink: true }}
                          />
                        </div>
                      )}
                    </RadioGroup>
                  </div>
                </>
              )}
            </div>

            <div className="edit-drawer-field-group">
              <FormControlLabel
                control={
                  <Checkbox
                    checked={state.hiveEndpointEnabled}
                    onChange={e =>
                      update({ hiveEndpointEnabled: e.target.checked })
                    }
                    size="small"
                  />
                }
                label="Hive Endpoint"
              />
              <div className="edit-drawer-helper-text metastore-drawer-checkbox-helper">
                Specify the Hive endpoint.
              </div>

              {state.hiveEndpointEnabled && (
                <div className="metastore-drawer-hive-fields">
                  <ProjectIdField
                    id="hive-project-id"
                    label="Project ID *"
                    value={state.hiveProjectId}
                    onChange={changeHiveProjectId}
                    onBrowse={() => setProjectModalTarget('hive')}
                  />

                  <AsyncOptionsSelect
                    id="hive-catalog-id-select"
                    label="Catalog ID"
                    value={state.hiveCatalogId}
                    options={hiveCatalogsList}
                    isLoading={isLoadingHiveCatalogs}
                    loadingText="Loading catalogs..."
                    emptyText="No catalogs found in project"
                    onChange={hiveCatalogId =>
                      update({
                        hiveCatalogId,
                        // Keep the name in sync with the ID unless it was edited.
                        hiveCatalogName:
                          !state.hiveCatalogName ||
                          state.hiveCatalogName === state.hiveCatalogId
                            ? hiveCatalogId
                            : state.hiveCatalogName
                      })
                    }
                  />

                  <TextField
                    id="hive-catalog-name"
                    label="Catalog Name *"
                    placeholder="Catalog Name"
                    value={state.hiveCatalogName}
                    onChange={e => update({ hiveCatalogName: e.target.value })}
                    error={hiveCatalogNameError}
                    helperText={
                      hiveCatalogNameError
                        ? CATALOG_NAME_INVALID_ERROR
                        : undefined
                    }
                    variant="outlined"
                    size="small"
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                  />
                </div>
              )}
            </div>
          </>
        )}

        {state.metastoreType === 'dataproc' && (
          <>
            <div className="edit-drawer-helper-text metastore-drawer-intro">
              Configure the cluster to use Dataproc Metastore as its Hive
              metastore.{' '}
              <a
                href="https://cloud.google.com/dataproc-metastore/docs"
                target="_blank"
                rel="noopener noreferrer"
                className="runtime-profile-learn-more"
              >
                Learn more
                <ExternalLinkIcon />
              </a>
            </div>

            <div className="edit-drawer-field-group">
              <ProjectIdField
                id="dpms-project-id"
                label="Selected project"
                value={state.projectId}
                onChange={changeProjectId}
                onBrowse={() => setProjectModalTarget('project')}
              />
            </div>

            <div className="edit-drawer-field-group">
              <AsyncOptionsSelect
                id="dpms-service-select"
                label="Metastore service"
                value={state.dataprocMetastoreService}
                fixedOptions={[METASTORE_NONE]}
                options={dpmsServicesList}
                isLoading={isLoadingDpmsServices}
                loadingText="Loading services..."
                emptyText="No services found in project"
                onChange={dataprocMetastoreService =>
                  update({ dataprocMetastoreService })
                }
              />
              <div className="edit-drawer-helper-text metastore-drawer-row">
                We recommend this option to persist table metadata when a
                cluster is shut down, for a metastore shared by different
                clusters, or for metadata operability across GCP products.
              </div>
            </div>
          </>
        )}
      </EditDrawer>

      <ProjectSelectorModal
        open={projectModalTarget !== null}
        selectedProjectId={
          projectModalTarget === 'hive' ? state.hiveProjectId : state.projectId
        }
        onClose={() => setProjectModalTarget(null)}
        onSelect={selectedId =>
          projectModalTarget === 'hive'
            ? changeHiveProjectId(selectedId)
            : changeProjectId(selectedId)
        }
      />

      {apiDialogOpen && (
        <ApiEnableDialog
          open={apiDialogOpen}
          message={METASTORE_API_NOT_ENABLED_MESSAGE}
          enableLink={enableLink}
          onCancel={() => setApiDialogOpen(false)}
          onEnable={() => setApiDialogOpen(false)}
        />
      )}
    </>
  );
};
