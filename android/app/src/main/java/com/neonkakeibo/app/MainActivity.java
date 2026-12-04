package com.neonkakeibo.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AndroidBackupPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
