<?php

use Bitrix\Main\EventManager;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\ModuleManager;

Loc::loadMessages(__FILE__);

class yrit_imcrmmention extends CModule
{
	public $MODULE_ID = 'yrit.imcrmmention';
	public $MODULE_VERSION;
	public $MODULE_VERSION_DATE;
	public $MODULE_NAME;
	public $MODULE_DESCRIPTION;
	public $PARTNER_NAME;
	public $PARTNER_URI;

	public function __construct()
	{
		$arModuleVersion = [];
		include __DIR__ . '/version.php';

		$this->MODULE_VERSION = $arModuleVersion['VERSION'];
		$this->MODULE_VERSION_DATE = $arModuleVersion['VERSION_DATE'];
		$this->MODULE_NAME = Loc::getMessage('YRIT_IMCRMMENTION_MODULE_NAME');
		$this->MODULE_DESCRIPTION = Loc::getMessage('YRIT_IMCRMMENTION_MODULE_DESCRIPTION');
		$this->PARTNER_NAME = Loc::getMessage('YRIT_IMCRMMENTION_PARTNER_NAME');
		$this->PARTNER_URI = Loc::getMessage('YRIT_IMCRMMENTION_PARTNER_URI');
	}

	public function DoInstall()
	{
		global $APPLICATION;

		if (!ModuleManager::isModuleInstalled('crm') || !ModuleManager::isModuleInstalled('im'))
		{
			$APPLICATION->ThrowException(Loc::getMessage('YRIT_IMCRMMENTION_INSTALL_ERROR_DEPENDENCIES'));

			return false;
		}

		ModuleManager::registerModule($this->MODULE_ID);
		$this->InstallEvents();

		return true;
	}

	public function DoUninstall()
	{
		$this->UnInstallEvents();
		ModuleManager::unRegisterModule($this->MODULE_ID);

		return true;
	}

	public function InstallEvents()
	{
		EventManager::getInstance()->registerEventHandler(
			'main',
			'OnProlog',
			$this->MODULE_ID,
			'\\Yrit\\ImCrmMention\\EventHandler',
			'onProlog'
		);

		return true;
	}

	public function UnInstallEvents()
	{
		EventManager::getInstance()->unRegisterEventHandler(
			'main',
			'OnProlog',
			$this->MODULE_ID,
			'\\Yrit\\ImCrmMention\\EventHandler',
			'onProlog'
		);

		return true;
	}
}
