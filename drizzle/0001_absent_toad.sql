CREATE TABLE `alpacaCredentials` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`keyIdEncrypted` text NOT NULL,
	`secretEncrypted` text NOT NULL,
	`baseUrl` varchar(128) NOT NULL DEFAULT 'https://paper-api.alpaca.markets',
	`keyHint` varchar(16),
	`lastVerifiedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `alpacaCredentials_id` PRIMARY KEY(`id`),
	CONSTRAINT `alpacaCredentials_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
CREATE TABLE `equitySnapshots` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`equity` double NOT NULL,
	`cash` double,
	`buyingPower` double,
	`recordedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `equitySnapshots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `scheduledJobs` (
	`name` varchar(64) NOT NULL,
	`taskUid` varchar(65) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `scheduledJobs_name` PRIMARY KEY(`name`)
);
--> statement-breakpoint
CREATE TABLE `strategies` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`name` varchar(200) NOT NULL,
	`description` text,
	`ideaText` text NOT NULL,
	`rule` json NOT NULL,
	`status` enum('active','paused','stopped') NOT NULL DEFAULT 'paused',
	`lastEvaluatedAt` timestamp,
	`lastTriggeredAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `strategies_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `strategyExecutions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`strategyId` int NOT NULL,
	`evaluatedAt` timestamp NOT NULL DEFAULT (now()),
	`triggered` boolean NOT NULL DEFAULT false,
	`observedValue` double,
	`threshold` double,
	`message` text,
	`orderId` int,
	CONSTRAINT `strategyExecutions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `strategyOrders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`strategyId` int NOT NULL,
	`alpacaOrderId` varchar(64) NOT NULL,
	`symbol` varchar(16) NOT NULL,
	`side` enum('buy','sell') NOT NULL,
	`quantity` double NOT NULL,
	`type` varchar(16) NOT NULL,
	`status` varchar(32) NOT NULL,
	`filledPrice` double,
	`filledQty` double,
	`submittedAt` timestamp NOT NULL DEFAULT (now()),
	`filledAt` timestamp,
	`raw` json,
	CONSTRAINT `strategyOrders_id` PRIMARY KEY(`id`)
);
