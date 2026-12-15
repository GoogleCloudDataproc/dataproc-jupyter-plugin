# Copyright 2023 Google LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
# https://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

from datetime import datetime
import json
import os
import re
import subprocess
from subprocess import CalledProcessError, SubprocessError


from google.cloud.jupyter_config.config import (
    async_run_gcloud_subcommand,
    clear_gcloud_cache,
    gcp_project_number,
    gcp_region,
)
from jupyter_server.base.handlers import APIHandler
from jupyter_server.gateway.gateway_client import GatewayClient
from jupyter_server.serverapp import ServerApp
from jupyter_server.utils import url_path_join
from traitlets import Bool, Undefined, Unicode
from traitlets.config import SingletonConfigurable

from dataproc_jupyter_plugin import credentials, urls
from dataproc_jupyter_plugin.commons import constants
from dataproc_jupyter_plugin.controllers import (
    bigquery,
    checkApiEnabled
)
from dataproc_jupyter_plugin.controllers.version import (
    LatestVersionController,
    UpdatePackage,
    tornado
)
from dataproc_jupyter_plugin.services import biglake


from importlib.metadata import version, PackageNotFoundError

try:
    __version__ = version("dataproc_jupyter_plugin")
except PackageNotFoundError:
    __version__ = "unknown"

_region_not_set_error = """GCP region not set in gcloud.

You must configure either the `compute/region` or `dataproc/region` setting
before you can use the Dataproc Jupyter Plugin.
"""

_project_number_not_set_error = """GCP project number not set in gcloud.

You must configure the `core/project` setting in gcloud to a project that you
have viewer permission on before you can use the Dataproc Jupyter Plugin.
"""


def configure_gateway_client_url(c, log, kernel_gateway_project_number):
    try:
        region = gcp_region()
        if not region:
            log.error(_region_not_set_error)
            return False

        project_number = kernel_gateway_project_number or gcp_project_number()
        if not project_number:
            log.error(_project_number_not_set_error)
            return False

        kernel_gateway_url = f"https://{project_number}-dot-{region}.kernels.googleusercontent.com"
        log.info(f"Updating remote kernel gateway URL to {kernel_gateway_url}")
        c.GatewayClient.url = kernel_gateway_url
        if GatewayClient.initialized():
            gateway_client = GatewayClient.instance()
            gateway_client.url = kernel_gateway_url
            if not os.environ.get(gateway_client.ws_url_env):
                gateway_client.ws_url = kernel_gateway_url.lower().replace("http", "ws")
        return True
    except SubprocessError as e:
        log.error(
            f"Error constructing the kernel gateway URL; configure your project, region, and credentials using gcloud: {e}"
        )
        return False


def _refresh_gateway_for_server(serverapp, config, log, config_project_number=None):
    """Clears cached gcloud/gateway tokens and updates live gateway endpoints."""
    clear_gcloud_cache()
    if GatewayClient.initialized():
        gateway_client = GatewayClient.instance()
        if gateway_client.auth_token is not None:
            gateway_client.auth_token = "Initial, invalid value"
        renewer = getattr(gateway_client, "gateway_token_renewer", None)
        if renewer is not None and hasattr(renewer, "_created"):
            renewer._created = datetime.min

    if config_project_number is None:
        raw_project_number = config.DataprocPluginConfig.kernel_gateway_project_number
        config_project_number = (
            raw_project_number
            if isinstance(raw_project_number, str)
            else DataprocPluginConfig.instance().kernel_gateway_project_number
        )

    if not configure_gateway_client_url(config, log, config_project_number):
        return

    if not GatewayClient.initialized() or serverapp is None:
        return
    gateway_client = GatewayClient.instance()
    if not gateway_client.gateway_enabled:
        return

    remote_ksm = getattr(
        getattr(serverapp, "kernel_spec_manager", None), "remote_manager", None
    )
    if remote_ksm is not None:
        base_endpoint = url_path_join(
            gateway_client.url, gateway_client.kernelspecs_endpoint
        )
        if hasattr(remote_ksm, "_get_endpoint_for_user_filter"):
            remote_ksm.base_endpoint = remote_ksm._get_endpoint_for_user_filter(
                base_endpoint
            )
        else:
            remote_ksm.base_endpoint = base_endpoint
        remote_ksm.base_resource_endpoint = url_path_join(
            gateway_client.url, gateway_client.kernelspecs_resource_endpoint
        )

    remote_km = getattr(
        getattr(serverapp, "kernel_manager", None), "remote_manager", None
    )
    if remote_km is not None and hasattr(remote_km, "kernels_url"):
        remote_km.kernels_url = url_path_join(
            gateway_client.url, gateway_client.kernels_endpoint or ""
        )


class DataprocPluginConfig(SingletonConfigurable):
    log_path = Unicode(
        "",
        config=True,
        help="File to log ServerApp and Dataproc Jupyter Plugin events.",
    )

    enable_bigquery_integration = Bool(
        False,
        config=True,
        help="Enable integration with BigQuery in JupyterLab",
    )

    enable_runtime_template_integration = Bool(
        False,
        config=True,
        help="Enable runtime template UI in JupyterLab",
    )

    enable_metastore_integration = Bool(
        False,
        config=True,
        help="Enable integration with metastore in JupyterLab",
    )

    # activate with the command line argument
    # `--DataprocPluginConfig.kernel_gateway_project_number=<project_number>`
    kernel_gateway_project_number = Unicode(
        "",
        config=True,
        help="Use this project number for kernel gateway and skip project number verification",
    )

    custom_user_agent = Unicode(
        f"dataproc-jupyter-plugin/{__version__}",
        config=True,
        help="Custom User-Agent header value for outbound requests to the kernels mixer.",
    )


class SettingsHandler(APIHandler):
    @tornado.web.authenticated
    def get(self):
        dataproc_plugin_config = ServerApp.instance().config.DataprocPluginConfig
        for t, v in DataprocPluginConfig.instance().traits().items():
            # The `DataprocPluginConfig` config value will be a dictionary holding
            # all of the settings that were explicitly set.
            #
            # We want the returned JSON object to also include settings where we
            # fallback to a default value, so we add in any addition traits that
            # we do not yet have a value for but for which a default has been defined.
            #
            # We explicitly filter out the `config`, `parent`, and `log` attributes
            # that are inherited from the `SingletonConfigurable` class.
            if t not in dataproc_plugin_config and t not in ["config", "parent", "log"]:
                if v.default_value is not Undefined:
                    dataproc_plugin_config[t] = v.default_value

        self.log.info(f"DataprocPluginConfig: {dataproc_plugin_config}")
        self.finish(json.dumps(dataproc_plugin_config))


class CredentialsHandler(APIHandler):
    # The following decorator should be present on all verb methods (head, get, post,
    # patch, put, delete, options) to ensure only authorized user can request the
    # Jupyter server
    @tornado.web.authenticated
    async def get(self):
        cached = await credentials.get_cached()
        if cached["config_error"] == 1:
            self.log.exception(f"Error fetching credentials from gcloud")
        self.finish(json.dumps(cached))


class LoginHandler(APIHandler):
    @tornado.web.authenticated
    async def post(self):
        cmd = "gcloud auth login"
        # gcloud asks questions on a terminal, such as a confirmation on Compute
        # Engine VMs. Nobody sees them here, so with no input gcloud takes its
        # default answers instead of waiting forever.
        process = subprocess.Popen(
            cmd,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            shell=True,
        )
        output, _ = process.communicate()
        # Check if the authentication was successful
        if process.returncode == 0:
            _refresh_gateway_for_server(
                self.settings.get("serverapp"), self.config, self.log
            )
            self.finish({"login": "SUCCEEDED"})
        else:
            self.finish({"login": "FAILED"})


class ConfigHandler(APIHandler):
    @tornado.web.authenticated
    async def post(self):
        ERROR_MESSAGE = "Project and region update "
        input_data = self.get_json_body()
        config_project_number = self.config.DataprocPluginConfig.kernel_gateway_project_number
        if config_project_number:
            self.log.debug(f"Using DataprocPluginConfig.kernel_gateway_project_number: {config_project_number}")
        project_id = input_data["projectId"]
        region = input_data["region"]
        # Validate inputs before processing
        if not config_project_number and not re.fullmatch(constants.PROJECT_REGEXP, project_id):
            self.set_status(400)
            self.finish({"error": f"Unsupported project ID: {project_id}"})
            return
        if not re.fullmatch(constants.REGION_REGEXP, region):
            self.set_status(400)
            self.finish({"error": f"Unsupported region: {region}"})
            return
        try:
            if not config_project_number:
                await async_run_gcloud_subcommand(f"config set project {project_id}")
            await async_run_gcloud_subcommand(f"config set dataproc/region {region}")
            _refresh_gateway_for_server(
                self.settings.get("serverapp"),
                self.config,
                self.log,
                config_project_number,
            )
            self.finish({"config": ERROR_MESSAGE + "successful"})
        except CalledProcessError as er:
            self.finish({"config": ERROR_MESSAGE + "failed"})


class UrlHandler(APIHandler):
    url = {}

    @tornado.web.authenticated
    async def get(self):
        url_map = await urls.map()
        self.log.info(f"Service URL map: {url_map}")
        self.finish(url_map)
        return


class LogHandler(APIHandler):
    @tornado.web.authenticated
    async def post(self):
        logger = self.log.getChild("DataprocPluginClient")
        log_body = self.get_json_body()
        logger.log(log_body["level"], log_body["message"])
        self.finish({"status": "OK"})


class ResourceManagerHandler(APIHandler):
    @tornado.web.authenticated
    async def post(self):
        try:
            project = await credentials._gcp_project()
            await async_run_gcloud_subcommand(
                f'projects describe {project} --format="value(projectNumber)"'
            )
            self.finish({"status": "OK"})
        except subprocess.CalledProcessError as er:
            self.finish({"status": "ERROR", "error": er.stderr})


class BigLakeCatalogsHandler(APIHandler):
    """Lists a project's catalogs from a Lakehouse runtime catalog endpoint.

    These BigLake endpoints don't answer the browser's CORS preflight, so the
    server calls them. Errors keep their HTTP status and are returned in
    BigLake's error shape, so the UI shows their message.
    """

    @tornado.web.authenticated
    async def get(self):
        status, body = await self._list_catalogs(
            self.get_argument("endpoint", ""), self.get_argument("project_id", "")
        )
        self.set_status(status)
        self.finish(body)

    async def _list_catalogs(self, endpoint, project_id):
        """Returns the (status, body) pair to send to the UI."""
        # The project ID becomes a URL path segment, so "." and ".." are rejected too.
        if (
            endpoint not in biglake.CATALOG_ENDPOINTS
            or not re.fullmatch(constants.PROJECT_REGEXP, project_id)
            or project_id in (".", "..")
        ):
            message = f"Unsupported catalog endpoint or project ID: {project_id}"
            return biglake.error_response(400, message)
        try:
            access_token = (await credentials.get_cached()).get("access_token")
            # Without a token, BigLake would only answer with a technical 401.
            if not access_token:
                message = "Not signed in to Google Cloud. Sign in with gcloud auth login and try again."
                return biglake.error_response(401, message)
            return await biglake.list_catalogs(
                self.log, endpoint, project_id, access_token
            )
        except Exception:
            self.log.exception("Error fetching BigLake catalogs")
            message = "Failed to fetch catalogs. See the Jupyter server log for details."
            return biglake.error_response(500, message)


def setup_handlers(web_app):
    host_pattern = ".*$"

    base_url = web_app.settings["base_url"]
    application_url = "dataproc-plugin"

    def full_path(name):
        return url_path_join(base_url, application_url, name)

    handlersMap = {
        "settings": SettingsHandler,
        "credentials": CredentialsHandler,
        "login": LoginHandler,
        "configuration": ConfigHandler,
        "getGcpServiceUrls": UrlHandler,
        "log": LogHandler,
        "bigQueryDataset": bigquery.DatasetController,
        "bigQueryTable": bigquery.TableController,
        "bigQueryDatasetInfo": bigquery.DatasetInfoController,
        "bigQueryTableInfo": bigquery.TableInfoController,
        "bigQueryPreview": bigquery.PreviewController,
        "bigQueryProjectsList": bigquery.ProjectsController,
        "bigQuerySearch": bigquery.SearchController,
        "biglakeCatalogs": BigLakeCatalogsHandler,
        "checkResourceManager": ResourceManagerHandler,
        "jupyterlabVersion": LatestVersionController,
        "updatePlugin": UpdatePackage,
        "checkApiEnabled": checkApiEnabled.CheckApiController,
        
    }
    handlers = [(full_path(name), handler) for name, handler in handlersMap.items()]
    web_app.add_handlers(host_pattern, handlers)
