package com.vynl.mobile;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugin nativo de pastas de música (SAF), registrado antes do bridge carregar.
        registerPlugin(LocalMusicPlugin.class);
        super.onCreate(savedInstanceState);
    }
}