# Установка DBT-UI в Kubernetes

Chart разворачивает веб-приложение и внутренний сервис проверки dbt. Метаданные и сессии хранятся во внешней PostgreSQL 16. Пример рассчитан на одну реплику web. При обновлении Kubernetes запускает дополнительный pod. Его init-контейнер выполняет миграции, а старая реплика обслуживает запросы до готовности новой. Кластеру нужны ресурсы для одновременного запуска двух pod web. Используйте web-образ версии rc.3 или новее с командой scripts/migrate.mjs.

## 1. Подготовьте образы

Из чистого checkout выбранного коммита соберите и опубликуйте оба образа в registry, доступном узлам кластера. Укажите свой адрес registry. Для установки в корне сайта оставьте BASE_PATH пустым. Для адреса вида https://catalog.example.org/catalog задайте BASE_PATH=/catalog при сборке и то же значение в basePath при установке. Ingress должен передавать префикс приложению целиком.

```bash
REGISTRY=registry.example.org/catalog
TAG=$(git rev-parse --short=12 HEAD)
BASE_PATH=''
docker build --build-arg ONYX_WEBAPP_BASE_PATH="$BASE_PATH" -t "$REGISTRY/web:$TAG" .
docker build -t "$REGISTRY/validator:$TAG" ./validator
docker push "$REGISTRY/web:$TAG"
docker push "$REGISTRY/validator:$TAG"
```

Сборочной машине нужен доступ к базовым образам, пакетам Bun, Python и dbt, а также к Google Fonts для сборки Next.js. В закрытый контур можно перенести уже собранные образы под архитектуру узлов.

## 2. Подготовьте БД, доступ и секреты

Создайте отдельную базу и пользователя PostgreSQL с правами создавать и изменять таблицы и индексы в схеме приложения. Схему инициализирует init-контейнер web. Обеспечьте доступ web к БД и к валидатору на TCP 8080. При использовании Keycloak его HTTPS issuer должен быть доступен из web и браузера.

В namespace установки создайте Secret с именем из `webSecret`. Передайте его через менеджер секретов площадки либо из локального файла формата KEY=value с ограниченными правами доступа. Включите следующие ключи:

| Ключ | Значение |
|---|---|
| DATABASE_URL | Строка подключения к выделенной БД с учётными данными и настройками TLS площадки |
| LOCAL_ADMIN_PASSWORD | Пароль локального администратора, если используется локальный вход |
| KEYCLOAK_CLIENT_SECRET | Секрет клиента, если используется Keycloak |

Для редактирования настройте хотя бы один способ входа. Для Keycloak задайте также `keycloak.issuer` и `keycloak.clientId` в values и зарегистрируйте callback `<siteUrl><basePath>/auth/callback`. Роли описаны в [инструкции приложения](../../../README.md#внешний-keycloak).

Пример для заранее созданного namespace и защищённого файла вне checkout:

```bash
kubectl -n catalog create secret generic dbt-ui-web --from-env-file=/secure/catalog.env
```

## 3. Установите chart

Скопируйте [values.yaml](values.yaml) в файл настроек площадки. Замените оба поля image на опубликованные ссылки с тегом коммита или digest. Укажите в siteUrl публичный HTTPS origin без пути. Для закрытого registry добавьте в imagePullSecrets элемент с полем name и именем registry Secret в том же namespace.

При использовании Ingress задайте ingress.enabled=true, ingress.className и ingress.tlsSecretName. Подготовьте DNS и TLS Secret для имени хоста из siteUrl. При использовании корпоративного Gateway направьте маршрут на Service web-catalog, порт 3000. Имя сервиса соответствует релизу catalog в примере ниже. Подберите ресурсы web и validator по результатам пробной нагрузки.

Из корня репозитория:

```bash
CHART=deploy/helm/dbt-ui
helm lint "$CHART" -f values-site.yaml
helm template catalog "$CHART" -n catalog -f values-site.yaml | kubectl -n catalog apply --dry-run=server -f -
helm upgrade --install catalog "$CHART" -n catalog -f values-site.yaml --wait --timeout 5m
kubectl -n catalog get pods,svc -l app.kubernetes.io/instance=catalog
```

## 4. Примите установку и подготовьте обновление

Откройте публичный URL, войдите как редактор, создайте тестовый объект и запустите проверку его YAML. Это проверяет маршрут браузера, права записи в БД и вызов dbt из web. На тестовом стенде перезапустите web через `kubectl -n catalog rollout restart deployment/web-catalog`, дождитесь готовности и откройте сохранённый объект. Логи валидатора доступны через `kubectl -n catalog logs deployment/validator-catalog`.

Перед обновлением сделайте резервную копию PostgreSQL и проверьте восстановление на отдельной БД. Укажите новые образы и повторите helm upgrade. Историю релиза показывает `helm history catalog -n catalog`. Команда `helm rollback catalog REVISION -n catalog --wait` возвращает ресурсы Kubernetes к выбранной ревизии. Изменения схемы и данных PostgreSQL сохраняются, поэтому заранее проверьте совместимость предыдущей версии или подготовьте восстановление из копии.
