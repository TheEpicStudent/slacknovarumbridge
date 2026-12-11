import { Client } from '@novarum/sdk';

import { App } from '@slack/bolt';
import env from 'dotenv'

env.config()

const client = new Client({
  token: process.env.NOVARUM_BOT_TOKEN,
  baseUrl: 'https://a.novarum.me',
});

const app = new App({
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  token: process.env.SLACK_BOT_TOKEN,
  appToken: process.env.SLACK_APP_TOKEN,
  socketMode: true
});

var lastsent = null

async function getSlackDisplayname(userID) {
    return app.client.users.info({user:userID})
}

app.event('message', async ({ event, slackclient, logger }) => {
    if (event.channel == process.env.SLACK_CHANNEL) {
        const username = await getSlackDisplayname(event.user)
        var coolvarname = ''
        if (lastsent != event.user) { coolvarname = `**[${username.user.profile.display_name}]**　|　`}
        lastsent = event.user
        var text = coolvarname + event.text
        text = text.replace('<@' + event.user + '>', '@' + username.user.profile.display_name)
        client.sendMessage(process.env.NOVARUM_CHANNEL, text.replace('@everyone','@/everyone'))
    }
});

client.on('messageCreate', async (message) => {
    try {
        if (message.data.author.isBot == true) return
        if (message.data.channelId != process.env.NOVARUM_CHANNEL) return
        await app.client.chat.postMessage({
            channel: process.env.SLACK_CHANNEL,
            markdown_text: message.content.replace('<!channel>', '@/channel').replace('<!channel|channel>', '@/channel').replace('@channel', '@/channel'),
            username: message.author.data.displayName + ' (novarum)',
            icon_url: message.author.data.avatarUrl
        })
        lastsent = null
    } catch (error) {}
});

await client.login();
console.log(`Logged in as ${client.user.tag}`);

(async () => {
  await app.start(process.env.PORT || 3000);
  app.logger.info('Slack is logged in');
})();