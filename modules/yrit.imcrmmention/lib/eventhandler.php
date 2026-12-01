<?php

namespace Yrit\ImCrmMention;

use Bitrix\Main\Context;
use Bitrix\Main\Loader;
use Bitrix\Main\UI\Extension;

class EventHandler
{
	public static function onProlog(): void
	{
		if (defined('ADMIN_SECTION') && ADMIN_SECTION === true)
		{
			return;
		}

		global $USER;
		if (!is_object($USER) || !$USER->IsAuthorized())
		{
			return;
		}

		$request = Context::getCurrent()->getRequest();
		if ($request->isAjaxRequest())
		{
			return;
		}

		if (!Loader::includeModule('im') || !Loader::includeModule('crm'))
		{
			return;
		}

		Extension::load('yrit.imcrmmention');
	}
}
