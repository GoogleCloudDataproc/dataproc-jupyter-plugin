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

import { requestAPI } from '../handler/handler';
const { version, name } = require('../../package.json');
export const VERSION_DETAIL = version;
export const PLUGIN_NAME = name;
export const CREATE_CLUSTER_URL =
  'https://console.cloud.google.com/dataproc/clusters';
export const CREATE_BATCH_URL =
  'https://console.cloud.google.com/dataproc/batches/create';

interface IGcpUrlResponseData {
  dataproc_url: string;
  compute_url: string;
  metastore_url: string;
  cloudkms_url: string;
  cloudresourcemanager_url: string;
  datacatalog_url: string;
  storage_url: string;
}
export const gcpServiceUrls = (async () => {
  const data = (await requestAPI('getGcpServiceUrls')) as IGcpUrlResponseData;
  const storage_url = new URL(data.storage_url);
  const storage_upload_url = new URL(data.storage_url);

  if (
    !storage_url.pathname ||
    storage_url.pathname === '' ||
    storage_url.pathname === '/'
  ) {
    // If the overwritten  storage_url doesn't contain a path, add it.
    storage_url.pathname = 'storage/v1/';
  }
  storage_upload_url.pathname = 'upload/storage/v1/';

  return {
    DATAPROC: data.dataproc_url + 'v1',
    COMPUTE: data.compute_url,
    METASTORE: data.metastore_url + 'v1',
    CLOUD_KMS: data.cloudkms_url + 'v1',
    CLOUD_RESOURCE_MANAGER: data.cloudresourcemanager_url + 'v1/projects',
    REGION_URL: data.compute_url + '/projects',
    CATALOG: data.datacatalog_url + 'v1/catalog:search',
    COLUMN: data.datacatalog_url + 'v1/',
    STORAGE: storage_url.toString(),
    STORAGE_UPLOAD: storage_upload_url.toString()
  };
})();
export const VIEW_LOGS_URL = 'https://console.cloud.google.com/logs';
export const POLLING_TIME_LIMIT = 10000;
export const POLLING_IMPORT_ERROR = 30000;
export const API_HEADER_CONTENT_TYPE = 'application/json';
export enum ClusterStatus {
  STATUS_RUNNING = 'RUNNING',
  STATUS_STOPPED = 'STOPPED',
  STATUS_ACTIVE = 'ACTIVE'
}
export enum BatchStatus {
  STATUS_PENDING = 'PENDING'
}
export const STATUS_RUNNING = 'RUNNING';
export const STATUS_ERROR = 'ERROR';
export const STATUS_DONE = 'DONE';
export const STATUS_CANCELLED = 'CANCELLED';
export const STATUS_SUCCESS = 'SUCCEEDED';
export const STATUS_FAIL = 'FAILED';
export const STATUS_STOPPED = 'STOPPED';
export const STATUS_STARTING = 'STARTING';
export const STATUS_STOPPING = 'STOPPING';
export const STATUS_DELETING = 'DELETING';
export const STATUS_SETUP_DONE = 'SETUP_DONE';
export const STATUS_CREATING = 'CREATING';
export const STATUS_PENDING = 'PENDING';
export const STATUS_PROVISIONING = 'Provisioning';
export const STATUS_ACTIVE = 'ACTIVE';
export const STATUS_TERMINATED = 'TERMINATED';
export const STATUS_TERMINATING = 'TERMINATING';
export const LABEL_TEXT = 'labels';
export const API_HEADER_BEARER = 'Bearer ';
export const SERVICE_ACCOUNT_KEY = 'serviceAccount';
export const SERVICE_ACCOUNT_LABEL = 'Service account';
export const EXECUTION_IDENTITY_LABEL = 'Execution identity';
export const USER_ACCOUNT_LABEL = 'User account';
export const NETWORK_KEY = 'networkUri';
export const NETWORK_LABEL = 'Network';
export const SUBNETWORK_KEY = 'subnetworkUri';
export const SUBNETWORK_LABEL = 'Sub network';
export const NETWORK_TAGS_KEY = 'networkTags';
export const NETWORK_TAGS_LABEL = 'Network tags';
export const METASTORE_SERVICE_KEY = 'metastoreService';
export const METASTORE_SERVICE_LABEL = 'Metastore service';
export const DATAPROC_CLUSTER_KEY = 'dataprocCluster';
export const DATAPROC_CLUSTER_LABEL = 'Dataproc cluster';
export const SPARK_HISTORY_SERVER_KEY = 'sparkHistoryServerConfig';
export const USER_INFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
export const LOGIN_STATE = '1';
export const QUERY_TABLE = 'system=dataproc_metastore AND type=TABLE parent=';
export const QUERY_DATABASE =
  'system=dataproc_metastore AND type=DATABASE parent=';
export const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
];
export const QUERY_FILE_MESSAGE =
  'Can be a GCS file with the gs:// prefix, an HDFS file on the cluster with the hdfs:// prefix, or a local file on the cluster with the file:// prefix';
export const MAIN_CLASS_MESSAGE =
  'The fully qualified name of a class in a provided or standard jar file, for example, com.example.wordcount, or a provided jar file to use the main class of that jar file';
export const JAR_FILE_MESSAGE =
  'Jar files are included in the CLASSPATH. Can be a GCS file with the gs:// prefix, an HDFS file on the cluster with the hdfs:// prefix, or a local file on the cluster with the file:// prefix.';
export const FILES_MESSAGE =
  'Files are included in the working directory of each executor. Can be a GCS file with the gs:// prefix, an HDFS file on the cluster with the hdfs:// prefix, or a local file on the cluster with the file:// prefix.';
export const ARCHIVE_FILES_MESSAGE =
  'Archive files are extracted in the Spark working directory. Can be a GCS file with the gs:// prefix, an HDFS file on the cluster with the hdfs:// prefix, or a local file on the cluster with the file:// prefix. Supported file types: .jar, .tar, .tar.gz, .tgz, .zip';
export const ARGUMENTS_MESSAGE =
  'Additional arguments to pass to the main class. Press Return after each argument.';
export const MAX_RESTART_MESSAGE =
  'Leave blank if you do not want to allow automatic restarts on job failure. ';
export const VIEW_LOGS_CLUSTER_URL =
  'https://console.cloud.google.com/logs/query;query=resource.type="cloud_dataproc_cluster" resource.labels.cluster_name=';
export const VIEW_LOGS_SESSION_URL =
  'https://console.cloud.google.com/logs/query;query=resource.type="cloud_dataproc_session"';
export const VIEW_LOGS_BATCH_URL =
  'https://console.cloud.google.com/logs/query;query=resource.type="cloud_dataproc_batch"';
export const RESTART_JOB_URL =
  'https://cloud.google.com/dataproc/docs/concepts/jobs/restartable-jobs';
export const SELF_MANAGED_CLUSTER =
  'https://cloud.google.com/dataproc-metastore/docs/attach-dataproc';
export const DATAPROC_TIER_DOC =
  'https://docs.cloud.google.com/managed-spark/docs/tiers';
export const LIGHTNING_ENGINE_DOC =
  'https://cloud.google.com/dataproc-serverless/docs/guides/lightning-engine';
export const SECURITY_KEY =
  'https://console.cloud.google.com/security/kms/keyrings';
export const SERVICE_ACCOUNT =
  'https://cloud.google.com/compute/docs/access/service-accounts';
export const STAGING_BUCKET_LEARN_MORE =
  'https://cloud.google.com/storage/docs/buckets#naming';
export const CUSTOM_CONTAINERS =
  'https://cloud.google.com/dataproc-serverless/docs/guides/custom-containers';
export const SHARED_VPC = 'https://cloud.google.com/vpc/docs/shared-vpc';

export const CONTAINER_REGISTERY = 'https://console.cloud.google.com/gcr';
export const ARTIFACT_REGISTERY = 'https://console.cloud.google.com/artifacts';
export const METASTORE_MESSAGE =
  'We recommend this option to persist table metadata when the batch finishes processing. A metastore can be shared across many serverless batches in different projects and GCP regions.';
export const METASTORE_LOADING_LABEL =
  'Loading Metastore Service From Other Regions';
export const CUSTOM_CONTAINER_MESSAGE =
  'Specify a custom container image to add Java or Python dependencies not provided by the default container';
export const CUSTOM_CONTAINER_MESSAGE_PART =
  'image. You must host your custom container on';
export const SPARK = 'Spark';
export const SPARKSQL = 'SparkSQL';
export const SPARKR = 'SparkR';
export const PYSPARK = 'PySpark';
export const DCU_HOURS = 3600000;
export const GB_MONTHS = 2592000;
export const TITLE_LAUNCHER_CATEGORY = 'Google Cloud Resources';
export const SPARK_HISTORY_SERVER = 'Spark History Server';
export const DEFAULT_LABEL_DETAIL = 'client:bigquery-jupyter-plugin';
export const JOB_FIELDS_EXCLUDED = ['queryList', 'properties', 'args'];
export const BATCH_FIELDS_EXCLUDED = ['queryList', 'properties'];
export const KEY_MESSAGE =
  'Example format:projects/<project-name>/locations/<location-name>/keyRings/<keyring-name>/cryptoKeys/<key-name>';
export const SHARED_SUBNETWORK_URI_MESSAGE =
  'Example format: projects/<host-project>/regions/<region>/subnetworks/<subnetwork>';
export const SHARED_SUBNETWORK_URI_REGEX =
  /^projects\/[a-z0-9](?:[a-z0-9.:-]*[a-z0-9])?\/regions\/[a-z][a-z0-9-]*[a-z0-9]\/subnetworks\/[a-z](?:[-a-z0-9]{0,61}[a-z0-9])?$/;
export const isValidSharedSubnetworkUri = (value: string): boolean => {
  const trimmed = value.trim();
  return !trimmed.includes('..') && SHARED_SUBNETWORK_URI_REGEX.test(trimmed);
};
export enum HTTP_METHOD {
  GET = 'GET',
  POST = 'POST'
}
export const NETWORK_TAG_MESSAGE =
  'Network tags are text attributes you can add to make firewall rules and routes applicable to specific VM instances.';
export const LOGIN_ERROR_MESSAGE =
  'Please navigate to Settings -> Google BigQuery Settings to login and continue';
export const NOTEBOOK_TEMPLATES_LIST_URL =
  'https://api.github.com/repos/GoogleCloudPlatform/ai-ml-recipes/contents/.ci/index.json';
export type scheduleMode = 'runNow' | 'runSchedule';
export const scheduleValueExpression = '30 17 * * 1-5'; //Expression for schedule Value in Scheduler Jobs
export const PLUGIN_ID = 'dataproc_jupyter_plugin:plugin';
export const SPARK_RESOURCE_ALLOCATION_INFO_URL =
  'https://cloud.google.com/dataproc-serverless/docs/concepts/properties';
export const SPARK_AUTOSCALING_INFO_URL =
  'https://cloud.google.com/dataproc-serverless/docs/concepts/autoscaling#spark_dynamic_allocation_properties';
export const SPARK_GPU_INFO_URL =
  'https://cloud.google.com/dataproc-serverless/docs/guides/gpus-serverless';
export const SPARK_META_STORE_INFO_URL =
  'https://cloud.google.com/bigquery/docs/blms-use-dataproc#interactive-spark';
export const RESOURCE_ALLOCATION_DEFAULT = [
  'spark.driver.cores:4',
  'spark.driver.memory:12200m',
  'spark.driver.memoryOverhead:1220m',
  'spark.dataproc.driver.disk.size:400g',
  'spark.dataproc.driver.disk.tier:standard',
  'spark.executor.cores:4',
  'spark.executor.memory:12200m',
  'spark.executor.memoryOverhead:1220m',
  'spark.dataproc.executor.disk.size:400g',
  'spark.dataproc.executor.disk.tier:standard',
  'spark.executor.instances:2'
];
export const AUTO_SCALING_DEFAULT = [
  'spark.dynamicAllocation.enabled:true',
  'spark.dynamicAllocation.initialExecutors:2',
  'spark.dynamicAllocation.minExecutors:2',
  'spark.dynamicAllocation.maxExecutors:1000',
  'spark.dynamicAllocation.executorAllocationRatio:0.3',
  'spark.reducer.fetchMigratedShuffle.enabled:false'
];

export const META_STORE_DEFAULT = [
  'spark.sql.catalog.biglake:org.apache.iceberg.spark.SparkCatalog',
  'spark.sql.catalog.biglake.type:hadoop',
  'spark.sql.catalog.biglake.warehouse:'
];

export const META_STORE_TYPES = [
  { value: 'none', label: 'No Metastore' },
  { value: 'biglake', label: 'Biglake Metastore' },
  { value: 'dataproc', label: 'Dataproc Metastore' }
];

export const GPU_DEFAULT = [
  'spark.dataproc.driverEnv.LANG:C.UTF-8',
  'spark.executorEnv.LANG:C.UTF-8',
  'spark.dataproc.executor.compute.tier:premium',
  'spark.dataproc.executor.resource.accelerator.type:l4',
  'spark.plugins:com.nvidia.spark.SQLPlugin',
  'spark.task.resource.gpu.amount',
  'spark.shuffle.manager:com.nvidia.spark.rapids.RapidsShuffleManager'
];
export const SELECT_FIELDS = [
  'spark.dataproc.driver.disk.tier',
  'spark.dataproc.executor.disk.tier',
  'spark.dynamicAllocation.enabled',
  'spark.reducer.fetchMigratedShuffle.enabled'
];
export const MEMORY_RELATED_PROPERTIES = [
  'spark.driver.memory',
  'spark.driver.memoryOverhead',
  'spark.executor.memory',
  'spark.executor.memoryOverhead'
];
export const DISK_RELATED_PROPERTIES = [
  'spark.dataproc.driver.disk.size',
  'spark.dataproc.executor.disk.size'
];
export const CORE_RELATED_PROPERTIES = [
  'spark.driver.cores',
  'spark.executor.cores'
];
export const EXECUTOR_RELATED_PROPERTIES = [
  'spark.executor.instances',
  'spark.dynamicAllocation.maxExecutors'
];

export const DATAPROC_TIER_PROPERTY = 'dataproc.tier';
export const DATAPROC_LIGHTNING_ENGINE_PROPERTY = 'spark.dataproc.engine';
// Default GPU accelerator used for 'accelerated' Dataproc Serverless executors.
export const DATAPROC_DEFAULT_ACCELERATOR = 'l4';

export const BOOLEAN_SELECT_OPTIONS = [
  { key: 'true', value: 'true', text: 'true' },
  { key: 'false', value: 'false', text: 'false' }
];
export const TIER_SELECT_OPTIONS = [
  { key: 'standard', value: 'standard', text: 'standard' },
  { key: 'premium', value: 'premium', text: 'premium' }
];

export const LightningEngineDisplayNameMap = new Map<string, string>([
  ['default', 'Default'],
  ['lightningEngine', 'Lightning Engine']
]);

export const TierDisplayNameMap = new Map<string, string>([
  ['premium', 'Premium'],
  ['standard', 'Standard']
]);

export const CLOUD_COMPOSER_API =
  'https://console.developers.google.com/apis/api/composer.googleapis.com';

export const DATAPROC_SERVICE_NAME = 'dataproc';
export const BIGQUERY_SERVICE_NAME = 'bigquery';

export const PAGE_SIZE = 50;

export const DEFAULT_PUBLIC_PROJECT_ID = 'bigquery-public-data';

export const BIGQUERY_API_URL =
  'https://console.cloud.google.com/apis/library/bigquery.googleapis.com';

export const METASTORE_API_URL =
  'https://console.cloud.google.com/apis/library/metastore.googleapis.com';
export const METASTORE_API_NOT_ENABLED_MESSAGE =
  'The Dataproc Metastore API is not enabled for this project.';

export const DEFAULT_GENERAL_EXECUTOR_TYPE = 'highmem-4';
export const DEFAULT_ACCELERATED_EXECUTOR_TYPE = 'l4-4';
// Standard tier allows <= 7,424 MB memory per core (incl. 40% overhead), so highmem shapes are not supported.
export const DEFAULT_STANDARD_TIER_EXECUTOR_TYPE = 'standard-4';

/**
 * Predefined Dataproc Serverless Standard (CPU only) machine types
 */
export const DATAPROC_STANDARD_MACHINE_TYPES = [
  {
    name: 'standard-4',
    label: 'standard-4 (4 vCPU, 16 GB)',
    vCPUs: 4,
    memory: '16g',
    category: 'general' as const
  },
  {
    name: 'highmem-4',
    label: 'highmem-4 (4 vCPU, 32 GB)',
    vCPUs: 4,
    memory: '32g',
    category: 'general' as const
  },
  {
    name: 'standard-8',
    label: 'standard-8 (8 vCPU, 32 GB)',
    vCPUs: 8,
    memory: '32g',
    category: 'general' as const
  },
  {
    name: 'highmem-8',
    label: 'highmem-8 (8 vCPU, 64 GB)',
    vCPUs: 8,
    memory: '64g',
    category: 'general' as const
  },
  {
    name: 'standard-16',
    label: 'standard-16 (16 vCPU, 64 GB)',
    vCPUs: 16,
    memory: '64g',
    category: 'general' as const
  },
  {
    name: 'highmem-16',
    label: 'highmem-16 (16 vCPU, 128 GB)',
    vCPUs: 16,
    memory: '128g',
    category: 'general' as const
  }
];

/**
 * Predefined Dataproc Serverless Accelerated (GPU-attached) machine types
 * Ref: One-Pager: Executor Configuration & Sizing Option Mapping
 * `label` is shown in the machine type dropdowns and `displayName` in the
 * Summary and the Executor and driver configuration section, as in the
 * Cloud Console.
 */
export const DATAPROC_ACCELERATED_MACHINE_TYPES = [
  {
    name: 'l4-4',
    label: 'L4 (4 vCPU)',
    displayName: 'l4-4 (4 vCPU, 16 GB, 1 GPU)',
    vCPUs: 4,
    memory: '13384m',
    acceleratorType: 'l4',
    gpuCount: 1,
    category: 'accelerated' as const
  },
  {
    name: 'l4-8',
    label: 'L4 (8 vCPU)',
    displayName: 'l4-8 (8 vCPU, 32 GB, 1 GPU)',
    vCPUs: 8,
    memory: '26768m',
    acceleratorType: 'l4',
    gpuCount: 1,
    category: 'accelerated' as const
  },
  {
    name: 'l4-12',
    label: 'L4 (12 vCPU)',
    displayName: 'l4-12 (12 vCPU, 48 GB, 1 GPU)',
    vCPUs: 12,
    memory: '40152m',
    acceleratorType: 'l4',
    gpuCount: 1,
    category: 'accelerated' as const
  },
  {
    name: 'l4-16',
    label: 'L4 (16 vCPU)',
    displayName: 'l4-16 (16 vCPU, 64 GB, 1 GPU)',
    vCPUs: 16,
    memory: '53536m',
    acceleratorType: 'l4',
    gpuCount: 1,
    category: 'accelerated' as const
  },
  {
    name: 'l4-24',
    label: 'L4 (24 vCPU)',
    displayName: 'l4-24 (24 vCPU, 96 GB, 2 GPUs)',
    vCPUs: 24,
    memory: '113072m',
    acceleratorType: 'l4',
    gpuCount: 2,
    category: 'accelerated' as const
  },
  {
    name: 'l4-48',
    label: 'L4 (48 vCPU)',
    displayName: 'l4-48 (48 vCPU, 192 GB, 4 GPUs)',
    vCPUs: 48,
    memory: '160608m',
    acceleratorType: 'l4',
    gpuCount: 4,
    category: 'accelerated' as const
  },
  {
    name: 'l4-96',
    label: 'L4 (96 vCPU)',
    displayName: 'l4-96 (96 vCPU, 384 GB, 8 GPUs)',
    vCPUs: 96,
    memory: '321216m',
    acceleratorType: 'l4',
    gpuCount: 8,
    category: 'accelerated' as const
  },
  {
    name: 'a100-40',
    label: 'A100 40GB (12 vCPU)',
    displayName: 'a100-40 (12 vCPU, 78 GB, 1 GPU)',
    vCPUs: 12,
    memory: '78040m',
    acceleratorType: 'a100-40',
    gpuCount: 1,
    category: 'accelerated' as const
  },
  {
    name: 'a100-80',
    label: 'A100 80GB (12 vCPU)',
    displayName: 'a100-80 (12 vCPU, 165 GB, 1 GPU)',
    vCPUs: 12,
    memory: '165080m',
    acceleratorType: 'a100-80',
    gpuCount: 1,
    category: 'accelerated' as const
  }
];

/**
 * Runtime Profile form intro text
 */
export const RUNTIME_PROFILE_INTRO_TEXT =
  'A runtime profile is a reusable set of Serverless Spark runtime settings, such as executor configuration. You can create interactive notebooks and submit workloads with a runtime profile.';

/**
 * Navigation between the runtime profile form and the listing page, which
 * lives on the Spark tab of the Google Cloud Settings widget.
 */
/** Title of the Google Cloud Settings main-area widget. */
export const SETTINGS_WIDGET_TITLE = 'Config Setup';
/** Command that opens the Google Cloud Settings widget. */
export const SETTINGS_COMMAND_ID = 'cloud-dataproc-settings:configure';

/**
 * Tier section constants
 */
export const TIER_SECTION_TITLE = 'Tier';
export const TIER_SECTION_SUBTITLE =
  'Managed Service for Apache Spark offers two tiers for workload execution. Use premium tier for accelerated machine types and faster workload execution.';
export const TIER_PREMIUM_TITLE = 'Premium';
export const TIER_PREMIUM_DESC =
  'Optimized for complex or latency-sensitive queries with acceleration engines.';
export const TIER_STANDARD_TITLE = 'Standard';
export const TIER_STANDARD_DESC =
  'Standard Spark execution environment for routine data processing.';
export const TIER_STANDARD_INFO_BANNER =
  'Standard tier will only affect batch execution. Interactive sessions always execute on premium tier.';
export const LIGHTNING_ENGINE_CHECKBOX_LABEL =
  'Enable Lightning Engine to accelerate performance';
export const LIGHTNING_ENGINE_CHECKBOX_DESC =
  'Turn on to accelerate your Spark jobs with Lightning Engine.';

/**
 * Executor configuration section constants
 */
export const EXECUTOR_CONFIG_SECTION_TITLE = 'Executor configuration';
export const EXECUTOR_CONFIG_SECTION_SUBTITLE =
  'The size and configuration of the Spark driver and executors that run your workload. You can choose a separate configuration for the driver under additional configuration.';
export const EXECUTOR_CATEGORY_GENERAL_TITLE = 'General';
export const EXECUTOR_CATEGORY_GENERAL_SUB1 = 'CPU only';
export const EXECUTOR_CATEGORY_GENERAL_SUB2 = 'Suited for most ETL workloads';
export const EXECUTOR_CATEGORY_ACCELERATED_TITLE = 'Accelerated';
export const EXECUTOR_CATEGORY_ACCELERATED_SUB1 = 'Includes GPUs';
export const EXECUTOR_CATEGORY_ACCELERATED_SUB2 =
  'Best for data science and AI/ML workloads';
export const EXECUTOR_CATEGORY_ACCELERATED_SUB3 =
  'Available with premium tier only';
export const EXECUTOR_SHAPES_SUBHEADING =
  'Shapes for common workloads, optimized for cost and flexibility';
export const EXECUTOR_ACCELERATED_SHAPES_SUBHEADING =
  'Shapes with GPUs attached, for training and inference workloads';

/**
 * Executor and driver edit drawer disk & UI constants
 */
export const DISK_TIER_HDD = 'HDD (standard)';
export const DISK_TIER_SSD = 'SSD (premium)';
export const DISK_TIER_OPTIONS: string[] = [DISK_TIER_HDD, DISK_TIER_SSD];

export const DEFAULT_HDD_DISK_SIZE = '400 GiB';
export const DEFAULT_SSD_DISK_SIZE = '375 GiB';

export const HDD_DISK_SIZES: string[] = [
  '300 GiB',
  '400 GiB',
  '500 GiB',
  '600 GiB',
  '700 GiB',
  '800 GiB',
  '900 GiB',
  '1000 GiB',
  '1100 GiB',
  '1200 GiB',
  '1300 GiB',
  '1400 GiB',
  '1500 GiB'
];

export const SSD_DISK_SIZES: string[] = [
  '375 GiB',
  '750 GiB',
  '1500 GiB',
  '3000 GiB',
  '6000 GiB',
  '9000 GiB'
];

/**
 * SSD sizes offered for selection. Like the Cloud console, sizes stop at
 * 1500 GiB; SSD_DISK_SIZES also lists the larger sizes the service accepts,
 * so a profile saved with one of them keeps it.
 */
export const SELECTABLE_SSD_DISK_SIZES: string[] = [
  '375 GiB',
  '750 GiB',
  '1500 GiB'
];

/**
 * Nodes with more than this many vCPUs can't use a single 375 GiB local SSD,
 * so their SSD is at least MIN_MULTI_LOCAL_SSD_DISK_SIZE. L4 shapes are exempt.
 */
export const MAX_VCPUS_FOR_SINGLE_LOCAL_SSD = 10;
export const MIN_MULTI_LOCAL_SSD_DISK_SIZE = '750 GiB';

export const EXECUTOR_DRIVER_DRAWER_TITLE = 'Executor and driver configuration';
export const EXECUTOR_DRIVER_DRAWER_SUBTITLE =
  'Customize compute tier, driver, and executor configuration for your workloads.';
export const EXECUTOR_ONLY_SUBTITLE = 'Executors run your tasks.';
export const EXECUTOR_SHARED_SUBTITLE =
  'The driver and executors will share the same machine type and disk configuration.';
export const DIFFERENT_DRIVER_CHECKBOX_LABEL =
  'Use different configuration for driver';
export const DIFFERENT_DRIVER_CHECKBOX_DESC =
  'Driver will match executor settings unless checked.';
export const DRIVER_CONFIG_SECTION_TITLE = 'Driver configuration';
export const DRIVER_CONFIG_SECTION_SUBTITLE =
  'The driver coordinates your executors and manages metadata.';
export const DISK_HELPER_TEXT_STANDARD_TIER =
  'HDD (standard) is used for batch workloads on standard tier.';
export const DISK_HELPER_TEXT_ACCELERATED =
  'SSD (premium) is used for accelerated machine types.';
export const DISK_HELPER_TEXT_DEFAULT =
  'HDD (standard) suits most workloads. SSD (premium) costs more and pays off on shuffle-heavy or spill-heavy jobs.';
