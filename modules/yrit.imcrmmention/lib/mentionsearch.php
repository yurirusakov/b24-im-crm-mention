<?php

namespace Yrit\ImCrmMention;

use Bitrix\Crm\Item;
use Bitrix\Crm\Service\Container;
use Bitrix\Crm\Service\Factory;
use Bitrix\Crm\Settings\LeadSettings;

class MentionSearch
{
	private const MIN_QUERY_LENGTH = 2;
	private const MAX_QUERY_LENGTH = 100;
	private const MAX_WORDS = 5;
	private const LIMIT_TOTAL = 20;

	private int $userId;

	public function __construct(int $userId)
	{
		$this->userId = $userId;
	}

	public function search(string $query): array
	{
		$query = trim(mb_substr($query, 0, self::MAX_QUERY_LENGTH));
		if (mb_strlen($query) < self::MIN_QUERY_LENGTH && !ctype_digit($query))
		{
			return [];
		}

		$words = array_slice(preg_split('/\s+/u', $query, -1, PREG_SPLIT_NO_EMPTY), 0, self::MAX_WORDS);

		// Из каждого типа берём до LIMIT_TOTAL самых новых, затем сортируем общий список по дате создания
		$result = [];
		foreach ($this->getFactories() as $factory)
		{
			foreach ($this->findItems($factory, $query, $words) as $item)
			{
				$result[] = $this->formatItem($factory, $item);
			}
		}

		usort($result, static function (array $a, array $b): int {
			return [$b['createdTime'], $b['id']] <=> [$a['createdTime'], $a['id']];
		});

		$result = array_slice($result, 0, self::LIMIT_TOTAL);
		foreach ($result as &$row)
		{
			unset($row['createdTime']);
		}
		unset($row);

		return $result;
	}

	/**
	 * @return Factory[]
	 */
	private function getFactories(): array
	{
		$container = Container::getInstance();
		$factories = [];

		if (LeadSettings::getCurrent()->isEnabled())
		{
			$factories[] = $container->getFactory(\CCrmOwnerType::Lead);
		}
		$factories[] = $container->getFactory(\CCrmOwnerType::Deal);

		// Смарт-процессы, включая созданные в цифровых рабочих местах
		$types = $container->getDynamicTypesMap()
			->load(['isLoadStages' => false, 'isLoadCategories' => false])
			->getTypes();
		foreach ($types as $type)
		{
			$factories[] = $container->getFactory($type->getEntityTypeId());
		}

		return array_filter($factories);
	}

	/**
	 * @return Item[]
	 */
	private function findItems(Factory $factory, string $query, array $words): array
	{
		// Каждое слово запроса должно встречаться в названии, порядок слов не важен
		$titleConditions = ['LOGIC' => 'AND'];
		foreach ($words as $word)
		{
			$titleConditions[] = ['%' . Item::FIELD_NAME_TITLE => $word];
		}

		$conditions = ['LOGIC' => 'OR', $titleConditions];
		if (ctype_digit($query))
		{
			$conditions[] = ['=' . Item::FIELD_NAME_ID => (int)$query];
		}

		$select = [Item::FIELD_NAME_ID, Item::FIELD_NAME_TITLE];
		if ($factory->isFieldExists(Item::FIELD_NAME_CREATED_TIME))
		{
			$select[] = Item::FIELD_NAME_CREATED_TIME;
		}
		if ($factory->isCategoriesEnabled())
		{
			$select[] = Item::FIELD_NAME_CATEGORY_ID;
		}

		return $factory->getItemsFilteredByPermissions(
			[
				'select' => $select,
				'filter' => [$conditions],
				'order' => [Item::FIELD_NAME_ID => 'DESC'],
				'limit' => self::LIMIT_TOTAL,
			],
			$this->userId
		);
	}

	private function formatItem(Factory $factory, Item $item): array
	{
		$entityTypeId = $factory->getEntityTypeId();
		$id = $item->getId();
		$title = trim((string)$item->getTitle());
		$createdTime = $factory->isFieldExists(Item::FIELD_NAME_CREATED_TIME) ? $item->getCreatedTime() : null;

		return [
			'createdTime' => $createdTime ? $createdTime->getTimestamp() : 0,
			'entityTypeId' => $entityTypeId,
			'id' => $id,
			'typeName' => $factory->getEntityDescription(),
			'categoryName' => $this->getCategoryName($factory, $item),
			'title' => $title !== '' ? $title : ('#' . $id),
			'url' => (string)Container::getInstance()->getRouter()->getItemDetailUrl($entityTypeId, $id),
		];
	}

	private function getCategoryName(Factory $factory, Item $item): ?string
	{
		if (!$factory->isCategoriesEnabled())
		{
			return null;
		}

		$category = $factory->getCategory((int)$item->getCategoryId());

		return $category ? $category->getName() : null;
	}
}
