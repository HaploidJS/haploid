import { execa } from 'execa';

import { serverBooting } from './boot-server.mjs';

serverBooting.then(server => {
    const extraArgs = process.argv.slice(2);
    const pro = execa('npx', ['cypress', 'run', ...extraArgs], {
        stdio: 'inherit',
    });

    pro.on('exit', code => {
        server.close();

        if (code) {
            process.exit(code);
        }
    });
});
