<?php

namespace Yrit\ImCrmMention\Controller;

use Bitrix\Main\Engine\Controller;
use Bitrix\Main\Error;
use Bitrix\Main\Loader;
use Yrit\ImCrmMention\MentionSearch;

class Mention extends Controller
{
	/**
	 * BX.ajax.runAction('yrit:imcrmmention.mention.search', {data: {query: '...'}})
	 */
	public function searchAction(string $query = ''): ?array
	{
		if (!Loader::includeModule('crm'))
		{
			$this->addError(new Error('CRM module is not installed'));

			return null;
		}

		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			$this->addError(new Error('Access denied'));

			return null;
		}

		return [
			'items' => (new MentionSearch($userId))->search($query),
		];
	}
}
